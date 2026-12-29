from pathlib import Path
import sqlite3


MIGRATIONS_DIR = Path(__file__).with_name("migrations")


def apply_migrations(connection: sqlite3.Connection) -> None:
    connection.execute("PRAGMA foreign_keys = ON")
    current_version = connection.execute("PRAGMA user_version").fetchone()[0]
    migration_files = sorted(MIGRATIONS_DIR.glob("[0-9][0-9][0-9]_*.sql"))

    if migration_files:
        latest_version = int(migration_files[-1].name.split("_", 1)[0])
        if current_version > latest_version:
            raise RuntimeError(
                f"Nutrition database schema {current_version} is newer than "
                f"this code supports ({latest_version})."
            )

    for migration in migration_files:
        version = int(migration.name.split("_", 1)[0])
        if version <= current_version:
            continue
        if version != current_version + 1:
            raise RuntimeError(
                f"Missing nutrition schema migration {current_version + 1:03d}."
            )

        try:
            connection.executescript(migration.read_text(encoding="utf-8"))
        except sqlite3.Error:
            if connection.in_transaction:
                connection.rollback()
            raise

        current_version = connection.execute("PRAGMA user_version").fetchone()[0]
        if current_version != version:
            raise RuntimeError(
                f"Migration {migration.name} did not set schema version {version}."
            )
