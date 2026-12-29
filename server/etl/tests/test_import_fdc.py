import sqlite3
import tempfile
import unittest
import zipfile
from contextlib import closing
from pathlib import Path

from etl.import_fdc import _classify_derivation, import_release, promote_release


CSV_FIXTURES = {
    "nutrient.csv": (
        "id,name,unit_name,nutrient_nbr,rank\n"
        "1003,Protein,g,203,600\n"
    ),
    "food.csv": (
        "fdc_id,data_type,description,food_category_id,publication_date\n"
        "1,foundation_food,Spinach raw,11,2026-10-01\n"
        "2,sample_food,Hummus sample,16,2026-10-01\n"
        "3,market_acquisition,Acquired sample food,16,2026-10-01\n"
        "4,sub_sample_food,,16,2026-10-01\n"
        "5,agricultural_acquisition,Agricultural sample,16,2026-10-01\n"
    ),
    "measure_unit.csv": "id,name\n1000,cup\n",
    "food_nutrient.csv": (
        "id,fdc_id,nutrient_id,amount,data_points,derivation_id,min,max,median,footnote,min_year_acquired\n"
        "10,1,1003,2.86,1,5,,,,,2024\n"
        "12,2,1003,-0.05,1,,,,,,2024\n"
        "11,1,1003,,,,5,,,,2024\n"
    ),
    "food_nutrient_derivation.csv": (
        "id,code,description,source_id\n"
        "5,AN,Analytical,1\n"
    ),
    "food_portion.csv": (
        "id,fdc_id,seq_num,amount,measure_unit_id,portion_description,modifier,gram_weight,data_points,footnote,min_year_acquired\n"
        "20,1,1,1,1000,1 cup,chopped,180,1,,2024\n"
        "22,2,1,1,1000,1 portion,,50,1,,2024\n"
        "23,2,,2,1000,2 portions,,100,1,,2024\n"
        "24,,1,1,1000,unlinked portion,,30,1,,2024\n"
        "21,1,2,1,9999,unknown unit,,0,1,,2024\n"
    ),
}


def make_archive(
    directory: Path,
    *,
    include_derivations: bool = True,
    overrides: dict[str, str] | None = None,
) -> Path:
    archive_path = directory / "fdc-fixture.zip"
    with zipfile.ZipFile(archive_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, contents in CSV_FIXTURES.items():
            if name == "food_nutrient_derivation.csv" and not include_derivations:
                continue
            contents = (overrides or {}).get(name, contents)
            archive.writestr(f"release-folder/{name}", contents)
    return archive_path


class FdcImportTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary_directory.cleanup)
        self.directory = Path(self.temporary_directory.name)
        self.connection = sqlite3.connect(":memory:")
        self.addCleanup(self.connection.close)

    def test_zip_import_is_streamed_and_rerunnable(self) -> None:
        archive = make_archive(self.directory)
        first = import_release(self.connection, archive, "foundation", "2026-10")

        self.assertEqual(first.foods, 5)
        self.assertEqual(first.nutrients, 1)
        self.assertEqual(first.food_nutrients, 2)
        self.assertEqual(first.skipped_nutrient_values, 1)
        self.assertEqual(first.negative_nutrient_values, 1)
        self.assertEqual(first.food_portions, 3)
        self.assertEqual(first.skipped_portions, 2)
        self.assertEqual(first.foods_without_description, 1)
        self.assertEqual(first.unmapped_measure_units, 0)

        second = import_release(self.connection, archive, "foundation", "2026-10")
        self.assertEqual(second.foods, 5)
        self.assertEqual(
            self.connection.execute("SELECT COUNT(*) FROM foods").fetchone()[0],
            5,
        )
        self.assertEqual(
            self.connection.execute("SELECT COUNT(*) FROM food_nutrients").fetchone()[0],
            2,
        )
        self.assertEqual(
            self.connection.execute(
                "SELECT sequence_number FROM food_portions WHERE food_id = 2 AND sequence_number = 23"
            ).fetchone(),
            (23,),
        )
        self.assertEqual(
            self.connection.execute("SELECT COUNT(*) FROM food_portions").fetchone()[0],
            3,
        )

        self.assertEqual(
            self.connection.execute(
                "SELECT data_type FROM foods WHERE fdc_id = 2"
            ).fetchone()[0],
            "sample_food",
        )
        self.assertEqual(
            self.connection.execute(
                "SELECT amount, derivation_type FROM food_nutrients WHERE food_id = 2"
            ).fetchone(),
            (-0.05, "unknown"),
        )
        self.assertIsNone(
            self.connection.execute(
                "SELECT description FROM foods WHERE fdc_id = 4"
            ).fetchone()[0]
        )

    def test_import_keeps_source_derivation_id_without_lookup_file(self) -> None:
        archive = make_archive(self.directory, include_derivations=False)
        import_release(self.connection, archive, "foundation", "2026-10")

        row = self.connection.execute(
            """
            SELECT derivation_type, source_derivation_id, source_derivation_code
            FROM food_nutrients
            WHERE food_id = 1
            """
        ).fetchone()
        self.assertEqual(row, ("unknown", 5, None))

    def test_sr_legacy_food_data_type_alias_is_supported(self) -> None:
        archive = make_archive(
            self.directory,
            overrides={
                "food.csv": (
                    "fdc_id,data_type,description,food_category_id,publication_date\n"
                    "1,sr_legacy_food,Spinach raw,11,2018-04\n"
                ),
                "food_nutrient.csv": (
                    "id,fdc_id,nutrient_id,amount,data_points,derivation_id,min,max,median,footnote,min_year_acquired\n"
                    "10,1,1003,2.86,1,5,,,,,2018\n"
                ),
                "food_portion.csv": (
                    "id,fdc_id,seq_num,amount,measure_unit_id,portion_description,modifier,gram_weight,data_points,footnote,min_year_acquired\n"
                    "20,1,1,1,1000,1 cup,chopped,180,1,,2018\n"
                ),
            },
        )

        summary = import_release(self.connection, archive, "sr_legacy", "2018-04")

        self.assertEqual(summary.foods, 1)
        self.assertEqual(
            self.connection.execute(
                "SELECT data_type FROM foods WHERE fdc_id = 1"
            ).fetchone()[0],
            "sr_legacy",
        )

    def test_fndds_data_type_and_descriptive_portion_without_amount(self) -> None:
        archive = make_archive(
            self.directory,
            overrides={
                "food.csv": (
                    "fdc_id,data_type,description,food_category_id,publication_date\n"
                    "1,survey_fndds_food,Milk,11,2024-10-31\n"
                ),
                "food_nutrient.csv": (
                    "id,fdc_id,nutrient_id,amount,data_points,derivation_id,min,max,median,footnote,min_year_acquired\n"
                    "10,1,203,2.86,1,,,,,,\n"
                ),
                "food_portion.csv": (
                    "id,fdc_id,seq_num,amount,measure_unit_id,portion_description,modifier,gram_weight,data_points,footnote,min_year_acquired\n"
                    "20,1,1,,1000,1 cup,,180,1,,\n"
                ),
            },
        )

        summary = import_release(self.connection, archive, "fndds", "2024-10-31")

        self.assertEqual(summary.foods, 1)
        self.assertEqual(summary.defaulted_portion_amounts, 1)
        self.assertEqual(
            self.connection.execute(
                "SELECT data_type FROM foods WHERE fdc_id = 1"
            ).fetchone()[0],
            "fndds",
        )
        self.assertEqual(
            self.connection.execute(
                "SELECT amount, portion_description, gram_weight FROM food_portions"
            ).fetchone(),
            (1.0, "1 cup", 180.0),
        )
        self.assertEqual(
            self.connection.execute(
                "SELECT nutrient_id FROM food_nutrients WHERE food_id = 1"
            ).fetchone()[0],
            1003,
        )

    def test_derivation_descriptions_use_conservative_categories(self) -> None:
        self.assertEqual(
            _classify_derivation(
                "Estimated formulation based on ingredient list"
            ),
            "calculated",
        )
        self.assertEqual(
            _classify_derivation(
                "Based on another form of the food; Concentration adjustment"
            ),
            "calculated",
        )
        self.assertEqual(
            _classify_derivation("Assumed zero"),
            "unknown",
        )

    def test_promotion_reconciles_source_and_preserves_other_sources(self) -> None:
        database = self.directory / "nutrition.db"
        initial_foundation = make_archive(self.directory)
        promote_release(database, initial_foundation, "foundation", "2026-04")

        sr_legacy = make_archive(
            self.directory,
            overrides={
                "food.csv": (
                    "fdc_id,data_type,description,food_category_id,publication_date\n"
                    "100,sr_legacy_food,Spinach,11,2018-04\n"
                ),
                "food_nutrient.csv": (
                    "id,fdc_id,nutrient_id,amount,data_points,derivation_id,min,max,median,footnote,min_year_acquired\n"
                    "10,100,1003,2.86,1,5,,,,,2018\n"
                ),
                "food_portion.csv": (
                    "id,fdc_id,seq_num,amount,measure_unit_id,portion_description,modifier,gram_weight,data_points,footnote,min_year_acquired\n"
                    "20,100,1,1,1000,1 cup,,180,1,,2018\n"
                ),
            },
        )
        promote_release(database, sr_legacy, "sr_legacy", "2018-04")

        refreshed_foundation = make_archive(
            self.directory,
            overrides={
                "food.csv": (
                    "fdc_id,data_type,description,food_category_id,publication_date\n"
                    "1,foundation_food,Spinach raw,11,2026-10-01\n"
                ),
                "food_nutrient.csv": (
                    "id,fdc_id,nutrient_id,amount,data_points,derivation_id,min,max,median,footnote,min_year_acquired\n"
                    "10,1,1003,2.86,1,5,,,,,2026\n"
                ),
                "food_portion.csv": (
                    "id,fdc_id,seq_num,amount,measure_unit_id,portion_description,modifier,gram_weight,data_points,footnote,min_year_acquired\n"
                    "20,1,1,1,1000,1 cup,,180,1,,2026\n"
                ),
            },
        )
        promote_release(database, refreshed_foundation, "foundation", "2026-10")

        with closing(sqlite3.connect(database)) as promoted:
            self.assertEqual(
                promoted.execute(
                    "SELECT fdc_id, data_type FROM foods ORDER BY fdc_id"
                ).fetchall(),
                [(1, "foundation_food"), (100, "sr_legacy")],
            )
            self.assertEqual(
                promoted.execute(
                    "SELECT COUNT(*) FROM food_nutrients WHERE food_id IN (2, 3, 4, 5)"
                ).fetchone()[0],
                0,
            )
            self.assertEqual(
                promoted.execute("PRAGMA foreign_key_check").fetchall(),
                [],
            )

    def test_failed_promotion_leaves_current_database_unchanged(self) -> None:
        database = self.directory / "nutrition.db"
        valid_archive = make_archive(self.directory)
        promote_release(database, valid_archive, "foundation", "2026-04")

        invalid_fixtures = dict(CSV_FIXTURES)
        invalid_fixtures["food_nutrient.csv"] = (
            "id,fdc_id,nutrient_id,amount,data_points,derivation_id,min,max,median,footnote,min_year_acquired\n"
            "10,1,1003,not-a-number,1,5,,,,,2024\n"
        )
        invalid_archive = self.directory / "invalid-promotion.zip"
        with zipfile.ZipFile(invalid_archive, "w", compression=zipfile.ZIP_DEFLATED) as output:
            for name, contents in invalid_fixtures.items():
                output.writestr(name, contents)

        with self.assertRaisesRegex(ValueError, "invalid number in amount"):
            promote_release(database, invalid_archive, "foundation", "2026-10")

        with closing(sqlite3.connect(database)) as promoted:
            self.assertEqual(
                promoted.execute("SELECT COUNT(*) FROM foods").fetchone()[0],
                5,
            )
            self.assertEqual(
                promoted.execute(
                    "SELECT DISTINCT source_release FROM foods"
                ).fetchall(),
                [("2026-04",)],
            )
        self.assertEqual(
            list(self.directory.glob(".nutrition.staging-*")),
            [],
        )

    def test_failed_import_rolls_back_all_rows(self) -> None:
        invalid_fixtures = dict(CSV_FIXTURES)
        invalid_fixtures["food_nutrient.csv"] = (
            "id,fdc_id,nutrient_id,amount,data_points,derivation_id,min,max,median,footnote,min_year_acquired\n"
            "10,1,1003,not-a-number,1,5,,,,,2024\n"
        )
        archive = self.directory / "invalid.zip"
        with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as output:
            for name, contents in invalid_fixtures.items():
                output.writestr(name, contents)

        with self.assertRaisesRegex(ValueError, "invalid number in amount"):
            import_release(self.connection, archive, "foundation", "2026-10")

        self.assertEqual(
            self.connection.execute("SELECT COUNT(*) FROM foods").fetchone()[0],
            0,
        )
        self.assertEqual(
            self.connection.execute("SELECT COUNT(*) FROM nutrients").fetchone()[0],
            0,
        )


if __name__ == "__main__":
    unittest.main()
