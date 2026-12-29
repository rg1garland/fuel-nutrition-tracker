import argparse
import json
import math
import os
import sqlite3
import tempfile
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Iterable, Sequence

from .db import apply_migrations
from .fdc_csv import open_csv


BATCH_SIZE = 1000
DEFAULT_DATABASE = Path(__file__).parents[1] / "data" / "nutrition.db"
SOURCE_DATA_TYPES = {
    "foundation": {
        "foundation_food",
        "sample_food",
        "market_acquisition",
        "sub_sample_food",
        "agricultural_acquisition",
    },
    "sr_legacy": {"sr_legacy"},
    "fndds": {"fndds"},
}
SOURCE_TYPES = tuple(SOURCE_DATA_TYPES)
DATA_TYPE_NAMES = {
    "foundation": "foundation_food",
    "foundation foods": "foundation_food",
    "foundation_food": "foundation_food",
    "sample_food": "sample_food",
    "market_acquisition": "market_acquisition",
    "sub_sample_food": "sub_sample_food",
    "agricultural_acquisition": "agricultural_acquisition",
    "sr legacy": "sr_legacy",
    "sr_legacy": "sr_legacy",
    "sr_legacy_food": "sr_legacy",
    "survey (fndds)": "fndds",
    "survey_fndds_food": "fndds",
    "fndds": "fndds",
}

NUTRIENT_UPSERT = """
INSERT INTO nutrients (nutrient_id, nutrient_number, name, unit_name)
VALUES (?, ?, ?, ?)
ON CONFLICT (nutrient_id) DO UPDATE SET
    nutrient_number = excluded.nutrient_number,
    name = excluded.name,
    unit_name = excluded.unit_name
"""

FOOD_UPSERT = """
INSERT INTO foods (fdc_id, data_type, description, publication_date, source_release)
VALUES (?, ?, ?, ?, ?)
ON CONFLICT (fdc_id) DO UPDATE SET
    data_type = excluded.data_type,
    description = excluded.description,
    publication_date = excluded.publication_date,
    source_release = excluded.source_release
"""

FOOD_NUTRIENT_UPSERT = """
INSERT INTO food_nutrients (
    food_id, nutrient_id, amount, derivation_type, source_derivation_id,
    source_derivation_code, source_derivation_description
)
VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (food_id, nutrient_id, source_derivation_id) DO UPDATE SET
    amount = excluded.amount,
    derivation_type = excluded.derivation_type,
    source_derivation_code = excluded.source_derivation_code,
    source_derivation_description = excluded.source_derivation_description
"""

FOOD_PORTION_UPSERT = """
INSERT INTO food_portions (
    food_id, sequence_number, amount, measure_unit_id, measure_unit_name,
    portion_description, modifier, gram_weight
)
VALUES (?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (food_id, sequence_number) DO UPDATE SET
    amount = excluded.amount,
    measure_unit_id = excluded.measure_unit_id,
    measure_unit_name = excluded.measure_unit_name,
    portion_description = excluded.portion_description,
    modifier = excluded.modifier,
    gram_weight = excluded.gram_weight
"""


@dataclass
class ImportSummary:
    source: str
    release: str
    foods: int = 0
    nutrients: int = 0
    food_nutrients: int = 0
    food_portions: int = 0
    skipped_nutrient_values: int = 0
    negative_nutrient_values: int = 0
    skipped_portions: int = 0
    defaulted_portion_amounts: int = 0
    foods_without_description: int = 0
    foods_without_publication_date: int = 0
    unmapped_measure_units: int = 0
    unknown_derivations: int = 0


def _require_columns(
    reader: csv.DictReader, filename: str, required: Sequence[str]
) -> None:
    columns = set(reader.fieldnames or [])
    missing = sorted(set(required) - columns)
    if missing:
        raise ValueError(f"{filename} is missing required columns: {', '.join(missing)}")


def _required_text(
    row: dict[str, str | None], column: str, filename: str, row_number: int
) -> str:
    value = row.get(column)
    if value is None or not value.strip():
        raise ValueError(f"{filename} row {row_number}: {column} is required.")
    return value.strip()


def _optional_text(row: dict[str, str | None], column: str) -> str | None:
    value = row.get(column)
    return value.strip() if value and value.strip() else None


def _integer(
    value: str | None, column: str, filename: str, row_number: int
) -> int:
    if value is None or not value.strip():
        raise ValueError(f"{filename} row {row_number}: {column} is required.")
    try:
        return int(value)
    except ValueError as error:
        raise ValueError(
            f"{filename} row {row_number}: invalid integer in {column}: {value!r}."
        ) from error


def _optional_integer(
    value: str | None, column: str, filename: str, row_number: int
) -> int | None:
    if value is None or not value.strip():
        return None
    return _integer(value, column, filename, row_number)


def _number(
    value: str | None, column: str, filename: str, row_number: int
) -> float | None:
    if value is None or not value.strip():
        return None
    try:
        number = float(value)
    except ValueError as error:
        raise ValueError(
            f"{filename} row {row_number}: invalid number in {column}: {value!r}."
        ) from error
    if not math.isfinite(number):
        raise ValueError(
            f"{filename} row {row_number}: non-finite number in {column}."
        )
    return number


def _normalize_data_type(value: str, filename: str, row_number: int) -> str:
    normalized = DATA_TYPE_NAMES.get(value.strip().casefold())
    if normalized is None:
        raise ValueError(
            f"{filename} row {row_number}: unsupported FDC data type {value!r}."
        )
    return normalized


def _batches(rows: Iterable[tuple], batch_size: int = BATCH_SIZE) -> Iterable[list[tuple]]:
    batch: list[tuple] = []
    for row in rows:
        batch.append(row)
        if len(batch) == batch_size:
            yield batch
            batch = []
    if batch:
        yield batch


def _execute_batches(
    connection: sqlite3.Connection, statement: str, rows: Iterable[tuple]
) -> None:
    for batch in _batches(rows):
        connection.executemany(statement, batch)


def _import_nutrients(
    connection: sqlite3.Connection, source: Path, summary: ImportSummary
) -> None:
    filename = "nutrient.csv"
    with open_csv(source, filename) as reader:
        assert reader is not None
        _require_columns(reader, filename, ("id", "name", "unit_name", "nutrient_nbr"))

        def rows() -> Iterable[tuple]:
            for row_number, row in enumerate(reader, start=2):
                summary.nutrients += 1
                nutrient_number = row.get("nutrient_nbr")
                yield (
                    _integer(row.get("id"), "id", filename, row_number),
                    nutrient_number.strip() if nutrient_number and nutrient_number.strip() else None,
                    _required_text(row, "name", filename, row_number),
                    _required_text(row, "unit_name", filename, row_number),
                )

        _execute_batches(connection, NUTRIENT_UPSERT, rows())


def _import_foods(
    connection: sqlite3.Connection,
    source: Path,
    source_type: str,
    release: str,
    summary: ImportSummary,
) -> None:
    filename = "food.csv"
    with open_csv(source, filename) as reader:
        assert reader is not None
        _require_columns(
            reader,
            filename,
            ("fdc_id", "data_type", "description", "publication_date"),
        )

        def rows() -> Iterable[tuple]:
            for row_number, row in enumerate(reader, start=2):
                data_type = _normalize_data_type(
                    _required_text(row, "data_type", filename, row_number),
                    filename,
                    row_number,
                )
                supported_types = SOURCE_DATA_TYPES[source_type]
                if data_type not in supported_types:
                    raise ValueError(
                        f"{filename} row {row_number}: expected "
                        f"{', '.join(sorted(supported_types))}, "
                        f"found {data_type}."
                    )
                summary.foods += 1
                description = _optional_text(row, "description")
                publication_date = _optional_text(row, "publication_date")
                if description is None:
                    summary.foods_without_description += 1
                if publication_date is None:
                    summary.foods_without_publication_date += 1
                yield (
                    _integer(row.get("fdc_id"), "fdc_id", filename, row_number),
                    data_type,
                    description,
                    publication_date,
                    release,
                )

        _execute_batches(connection, FOOD_UPSERT, rows())


def _load_measure_units(source: Path) -> dict[int, str]:
    filename = "measure_unit.csv"
    units: dict[int, str] = {}
    with open_csv(source, filename) as reader:
        assert reader is not None
        _require_columns(reader, filename, ("id", "name"))
        for row_number, row in enumerate(reader, start=2):
            unit_id = _integer(row.get("id"), "id", filename, row_number)
            units[unit_id] = _required_text(row, "name", filename, row_number)
    return units


def _load_derivations(source: Path) -> dict[int, tuple[str | None, str | None]]:
    filename = "food_nutrient_derivation.csv"
    derivations: dict[int, tuple[str | None, str | None]] = {}
    with open_csv(source, filename, required=False) as reader:
        if reader is None:
            return derivations
        _require_columns(reader, filename, ("id", "code", "description"))
        for row_number, row in enumerate(reader, start=2):
            derivation_id = _integer(row.get("id"), "id", filename, row_number)
            code = row.get("code")
            description = row.get("description")
            derivations[derivation_id] = (
                code.strip() if code and code.strip() else None,
                description.strip() if description and description.strip() else None,
            )
    return derivations


def _classify_derivation(description: str | None) -> str:
    text = (description or "").strip().casefold()
    if not text:
        return "unknown"

    if "imput" in text:
        return "imputed"
    if "literature" in text or "published" in text:
        return "literature"
    if "survey" in text:
        return "survey_derived"
    if any(
        phrase in text
        for phrase in (
            "calculat",
            "derived",
            "estimated formulation",
            "based on another form",
            "concentration adjustment",
            "recipe; approximate ingredient proportions",
        )
    ):
        return "calculated"
    if "analyt" in text:
        return "lab_verified"
    return "unknown"


def _import_food_nutrients(
    connection: sqlite3.Connection,
    source: Path,
    source_type: str,
    nutrient_numbers: dict[str, int],
    derivations: dict[int, tuple[str | None, str | None]],
    summary: ImportSummary,
) -> None:
    filename = "food_nutrient.csv"
    with open_csv(source, filename) as reader:
        assert reader is not None
        _require_columns(reader, filename, ("fdc_id", "nutrient_id", "amount", "derivation_id"))

        def rows() -> Iterable[tuple]:
            for row_number, row in enumerate(reader, start=2):
                amount = _number(row.get("amount"), "amount", filename, row_number)
                if amount is None:
                    summary.skipped_nutrient_values += 1
                    continue
                if amount < 0:
                    summary.negative_nutrient_values += 1

                raw_derivation_id = _optional_integer(
                    row.get("derivation_id"), "derivation_id", filename, row_number
                )
                derivation_id = raw_derivation_id if raw_derivation_id is not None else -1
                code, description = derivations.get(derivation_id, (None, None))
                derivation_type = _classify_derivation(description)
                if derivation_type == "unknown":
                    summary.unknown_derivations += 1

                nutrient_id = _integer(
                    row.get("nutrient_id"), "nutrient_id", filename, row_number
                )
                if source_type == "fndds":
                    mapped_nutrient_id = nutrient_numbers.get(str(nutrient_id))
                    if mapped_nutrient_id is None:
                        raise ValueError(
                            f"{filename} row {row_number}: no nutrient matches "
                            f"FNDDS nutrient number {nutrient_id}."
                        )
                    nutrient_id = mapped_nutrient_id

                summary.food_nutrients += 1
                yield (
                    _integer(row.get("fdc_id"), "fdc_id", filename, row_number),
                    nutrient_id,
                    amount,
                    derivation_type,
                    derivation_id,
                    code,
                    description,
                )

        _execute_batches(connection, FOOD_NUTRIENT_UPSERT, rows())


def _import_food_portions(
    connection: sqlite3.Connection,
    source: Path,
    units: dict[int, str],
    summary: ImportSummary,
) -> None:
    filename = "food_portion.csv"
    with open_csv(source, filename) as reader:
        assert reader is not None
        _require_columns(
            reader,
            filename,
            (
                "fdc_id",
                "id",
                "seq_num",
                "amount",
                "measure_unit_id",
                "portion_description",
                "modifier",
                "gram_weight",
            ),
        )

        def rows() -> Iterable[tuple]:
            for row_number, row in enumerate(reader, start=2):
                if not row.get("fdc_id") or not row["fdc_id"].strip():
                    summary.skipped_portions += 1
                    continue

                amount = _number(row.get("amount"), "amount", filename, row_number)
                if amount is None and _optional_text(row, "portion_description"):
                    amount = 1
                    summary.defaulted_portion_amounts += 1
                gram_weight = _number(
                    row.get("gram_weight"), "gram_weight", filename, row_number
                )
                if amount is None or gram_weight is None or amount <= 0 or gram_weight <= 0:
                    summary.skipped_portions += 1
                    continue

                sequence_number = _optional_integer(
                    row.get("seq_num"), "seq_num", filename, row_number
                )
                if sequence_number is None:
                    sequence_number = _integer(
                        row.get("id"), "id", filename, row_number
                    )

                measure_unit_id = _optional_integer(
                    row.get("measure_unit_id"), "measure_unit_id", filename, row_number
                )
                measure_unit_name = (
                    units.get(measure_unit_id)
                    if measure_unit_id is not None
                    else None
                )
                if measure_unit_id is not None and measure_unit_name is None:
                    summary.unmapped_measure_units += 1

                summary.food_portions += 1
                yield (
                    _integer(row.get("fdc_id"), "fdc_id", filename, row_number),
                    sequence_number,
                    amount,
                    measure_unit_id,
                    measure_unit_name,
                    row.get("portion_description") or None,
                    row.get("modifier") or None,
                    gram_weight,
                )

        _execute_batches(connection, FOOD_PORTION_UPSERT, rows())


def import_release(
    connection: sqlite3.Connection,
    source: Path,
    source_type: str,
    release: str,
) -> ImportSummary:
    source = Path(source)
    if source_type not in SOURCE_TYPES:
        raise ValueError(f"Unsupported source type: {source_type}")
    if not release.strip():
        raise ValueError("A USDA release identifier is required.")

    apply_migrations(connection)
    summary = ImportSummary(source=source_type, release=release.strip())

    connection.execute("BEGIN IMMEDIATE")
    try:
        units = _load_measure_units(source)
        derivations = _load_derivations(source)
        _import_nutrients(connection, source, summary)
        _import_foods(connection, source, source_type, release.strip(), summary)
        nutrient_numbers = {
            number: nutrient_id
            for nutrient_id, number in connection.execute(
                """
                SELECT nutrient_id, nutrient_number
                FROM nutrients
                WHERE nutrient_number IS NOT NULL
                """
            )
        }
        _import_food_nutrients(
            connection,
            source,
            source_type,
            nutrient_numbers,
            derivations,
            summary,
        )
        _import_food_portions(connection, source, units, summary)
        connection.commit()
    except Exception:
        connection.rollback()
        raise

    return summary


def _validate_staged_database(
    connection: sqlite3.Connection, summary: ImportSummary
) -> None:
    if summary.foods == 0 or summary.food_nutrients == 0:
        raise ValueError("A release must contain foods and nutrient values.")

    integrity = connection.execute("PRAGMA integrity_check").fetchone()
    if integrity != ("ok",):
        raise RuntimeError(f"Staged database integrity check failed: {integrity!r}.")

    foreign_key_violations = connection.execute("PRAGMA foreign_key_check").fetchmany(10)
    if foreign_key_violations:
        raise RuntimeError(
            "Staged database has foreign-key violations: "
            f"{foreign_key_violations!r}."
        )

    data_types = tuple(SOURCE_DATA_TYPES[summary.source])
    placeholders = ", ".join("?" for _ in data_types)
    release_foods = connection.execute(
        f"""
        SELECT COUNT(*) FROM foods
        WHERE source_release = ? AND data_type IN ({placeholders})
        """,
        (summary.release, *data_types),
    ).fetchone()[0]
    if release_foods == 0:
        raise ValueError("No foods from the imported release remain in staging.")


def promote_release(
    database_path: Path,
    source: Path,
    source_type: str,
    release: str,
) -> ImportSummary:
    if source_type not in SOURCE_TYPES:
        raise ValueError(f"Unsupported source type: {source_type}")
    if not release.strip():
        raise ValueError("A USDA release identifier is required.")

    database_path = Path(database_path)
    database_path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, staged_name = tempfile.mkstemp(
        prefix=f".{database_path.stem}.staging-",
        suffix=database_path.suffix,
        dir=database_path.parent,
    )
    os.close(descriptor)
    staged_path = Path(staged_name)
    try:
        connection = sqlite3.connect(staged_path)
        try:
            if database_path.exists():
                current = sqlite3.connect(database_path)
                try:
                    current.backup(connection)
                finally:
                    current.close()

            summary = import_release(connection, source, source_type, release)

            data_types = tuple(SOURCE_DATA_TYPES[source_type])
            placeholders = ", ".join("?" for _ in data_types)
            connection.execute("BEGIN IMMEDIATE")
            connection.execute(
                f"""
                DELETE FROM foods
                WHERE data_type IN ({placeholders}) AND source_release != ?
                """,
                (*data_types, summary.release),
            )
            connection.commit()
            _validate_staged_database(connection, summary)
        finally:
            connection.close()

        os.replace(staged_path, database_path)
        return summary
    finally:
        if staged_path.exists():
            staged_path.unlink()


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Stream a USDA FoodData Central CSV release into SQLite."
    )
    parser.add_argument("--source", choices=SOURCE_TYPES, required=True)
    parser.add_argument("--release", required=True, help="USDA release identifier.")
    parser.add_argument(
        "--input",
        type=Path,
        required=True,
        help="Path to the USDA ZIP archive or an extracted CSV directory.",
    )
    parser.add_argument(
        "--database",
        type=Path,
        default=DEFAULT_DATABASE,
        help=f"SQLite output path (default: {DEFAULT_DATABASE}).",
    )
    parser.add_argument(
        "--promote",
        action="store_true",
        help="Import into a staged copy, reconcile the source, validate, and atomically promote.",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    args.database.parent.mkdir(parents=True, exist_ok=True)

    if args.promote:
        summary = promote_release(
            args.database, args.input, args.source, args.release
        )
    else:
        connection = sqlite3.connect(args.database)
        try:
            summary = import_release(
                connection, args.input, args.source, args.release
            )
        finally:
            connection.close()

    print(json.dumps(asdict(summary), sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
