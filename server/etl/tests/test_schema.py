import sqlite3
import unittest

from etl.db import apply_migrations


class NutritionSchemaTests(unittest.TestCase):
    def setUp(self) -> None:
        self.connection = sqlite3.connect(":memory:")
        apply_migrations(self.connection)

    def tearDown(self) -> None:
        self.connection.close()

    def test_migrations_are_idempotent(self) -> None:
        apply_migrations(self.connection)
        tables = {
            row[0]
            for row in self.connection.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            )
        }

        self.assertTrue(
            {"foods", "nutrients", "food_nutrients", "food_portions", "foods_fts"}
            <= tables
        )
        self.assertEqual(
            self.connection.execute("PRAGMA user_version").fetchone()[0],
            2,
        )

    def test_food_search_index_tracks_insert_update_and_delete(self) -> None:
        self.connection.execute(
            "INSERT INTO foods VALUES (?, ?, ?, ?, ?)",
            (1, "foundation_food", "Spinach raw", "2026-10-01", "2026-10"),
        )
        self.assertEqual(
            self.connection.execute(
                "SELECT rowid FROM foods_fts WHERE foods_fts MATCH 'spinach'"
            ).fetchall(),
            [(1,)],
        )

        self.connection.execute(
            "UPDATE foods SET description = ? WHERE fdc_id = ?",
            ("Spinach cooked", 1),
        )
        self.assertEqual(
            self.connection.execute(
                "SELECT rowid FROM foods_fts WHERE foods_fts MATCH 'raw'"
            ).fetchall(),
            [],
        )
        self.assertEqual(
            self.connection.execute(
                "SELECT rowid FROM foods_fts WHERE foods_fts MATCH 'cooked'"
            ).fetchall(),
            [(1,)],
        )

        self.connection.execute("DELETE FROM foods WHERE fdc_id = ?", (1,))
        self.assertEqual(
            self.connection.execute(
                "SELECT rowid FROM foods_fts WHERE foods_fts MATCH 'spinach'"
            ).fetchall(),
            [],
        )

    def test_food_nutrients_preserve_derivation_provenance(self) -> None:
        self.connection.execute(
            "INSERT INTO foods VALUES (?, ?, ?, ?, ?)",
            (1, "foundation_food", "Spinach, raw", "2026-10-01", "2026-10"),
        )
        self.connection.execute(
            "INSERT INTO nutrients VALUES (?, ?, ?, ?)",
            (1003, "203", "Protein", "g"),
        )

        self.connection.execute(
            """
            INSERT INTO food_nutrients (
                food_id, nutrient_id, amount, derivation_type,
                source_derivation_id, source_derivation_code,
                source_derivation_description
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (1, 1003, 2.86, "lab_verified", 1, "ANALYTICAL", "Analytical"),
        )

        stored = self.connection.execute(
            """
            SELECT derivation_type, source_derivation_code,
                   source_derivation_description
            FROM food_nutrients
            """
        ).fetchone()
        self.assertEqual(stored, ("lab_verified", "ANALYTICAL", "Analytical"))

    def test_foreign_keys_and_derivation_values_are_enforced(self) -> None:
        with self.assertRaises(sqlite3.IntegrityError):
            self.connection.execute(
                """
                INSERT INTO food_nutrients (
                    food_id, nutrient_id, amount, derivation_type
                ) VALUES (99, 99, 1, 'unknown')
                """
            )

        self.connection.execute(
            "INSERT INTO foods VALUES (?, ?, ?, ?, ?)",
            (1, "fndds", "Apple, raw", "2024-10-31", "2024-10"),
        )
        self.connection.execute(
            "INSERT INTO nutrients VALUES (?, ?, ?, ?)",
            (1003, "203", "Protein", "g"),
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.connection.execute(
                """
                INSERT INTO food_nutrients (
                    food_id, nutrient_id, amount, derivation_type
                ) VALUES (1, 1003, 1, 'not_a_valid_type')
                """
            )


if __name__ == "__main__":
    unittest.main()
