import csv
import io
import zipfile
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator


def _reader(stream: io.TextIOBase, filename: str) -> csv.DictReader:
    reader = csv.DictReader(stream)
    if reader.fieldnames is None:
        raise ValueError(f"{filename} has no CSV header.")
    reader.fieldnames = [
        field.strip().lstrip("\ufeff").casefold() for field in reader.fieldnames
    ]
    return reader


@contextmanager
def open_csv(
    source: Path, filename: str, *, required: bool = True
) -> Iterator[csv.DictReader | None]:
    source = Path(source)

    if source.is_dir():
        matches = [
            path
            for path in source.rglob("*")
            if path.is_file() and path.name.casefold() == filename.casefold()
        ]
        if len(matches) > 1:
            raise ValueError(f"Multiple {filename} files found under {source}.")
        if not matches:
            if required:
                raise FileNotFoundError(f"Could not find {filename} under {source}.")
            yield None
            return

        with matches[0].open("r", encoding="utf-8-sig", newline="") as stream:
            yield _reader(stream, filename)
        return

    if not source.is_file() or not zipfile.is_zipfile(source):
        raise ValueError(f"Input must be a USDA CSV directory or ZIP archive: {source}")

    with zipfile.ZipFile(source) as archive:
        matches = [
            info
            for info in archive.infolist()
            if not info.is_dir()
            and info.filename.replace("\\", "/").rsplit("/", 1)[-1].casefold()
            == filename.casefold()
        ]
        if len(matches) > 1:
            raise ValueError(f"Multiple {filename} files found in {source}.")
        if not matches:
            if required:
                raise FileNotFoundError(f"Could not find {filename} in {source}.")
            yield None
            return

        with archive.open(matches[0]) as binary:
            with io.TextIOWrapper(
                binary, encoding="utf-8-sig", newline=""
            ) as stream:
                yield _reader(stream, filename)
