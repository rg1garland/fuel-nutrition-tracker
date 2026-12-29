# USDA nutrition-data ETL

The importer reads a single FoodData Central CSV ZIP archive or an extracted
CSV directory. It streams CSV rows in bounded batches and writes to the
separate `data/nutrition.db` SQLite database. It does not modify `fuel.db` or
`fuel-reports.db`.

Python 3.11 or newer is required. The importer uses only the Python standard
library.

Run commands from the `server` directory. The latest consistently downloadable
Foundation release validated here is April 30, 2026; SR Legacy is April 2018:

```powershell
New-Item -ItemType Directory -Force data\raw | Out-Null
curl.exe -L --fail --show-error https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_csv_2026-04-30.zip -o data\raw\foundation-2026-04-30.zip
curl.exe -L --fail --show-error https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip -o data\raw\sr-legacy-2018-04.zip
curl.exe -L --fail --show-error https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_csv_2024-10-31.zip -o data\raw\fndds-2024-10-31.zip
python -m etl.import_fdc --source foundation --release 2026-04-30 --input data\raw\foundation-2026-04-30.zip --promote
python -m etl.import_fdc --source sr_legacy --release 2018-04 --input data\raw\sr-legacy-2018-04.zip --promote
python -m etl.import_fdc --source fndds --release 2024-10-31 --input data\raw\fndds-2024-10-31.zip --promote
```

Supported `--source` values are `foundation`, `sr_legacy`, and `fndds`.
`--input` may be a USDA ZIP archive or a directory containing one release's
CSV files. The release string is stored with each food row for provenance.
Missing food descriptions or publication dates are retained as SQL `NULL` and
counted in the JSON summary. Missing nutrient amounts and unusable portions are
skipped and counted; a portion without a food ID cannot be linked and is
skipped. Portions without a source sequence number use their source row ID as a
stable local sequence key. Negative nutrient values are preserved and counted
rather than silently clamped. Malformed IDs and values fail the import and roll
back its transaction.

FNDDS stores nutrient references as nutrient numbers, which the importer maps
to the canonical nutrient IDs in `nutrient.csv`. Its named portions may omit a
numeric amount; those are represented as amount `1` when a portion description
exists, with the description and gram weight retained.

The importer applies numbered SQL migrations using SQLite's `user_version`.
`--promote` builds a staging copy beside the target database, imports the
release, removes foods absent from the refreshed source, checks database
integrity and foreign keys, then atomically replaces the target. Other source
types are retained. The non-promoting default is useful for temporary
validation databases. Keep the server stopped while promoting on Windows so
no process holds the target database open.

Migration `002_food_search.sql` adds an FTS5 index over food descriptions and
triggers that keep it synchronized with food inserts, description updates and
deletes. The Node server opens this catalog read-only (`query_only`) and uses
it to search Foundation Foods, SR Legacy and FNDDS alongside live USDA
Branded and Open Food Facts results. Set `NUTRITION_DB_PATH` to override the
default `data/nutrition.db` path (relative paths are resolved from the server
working directory). The catalog is optional: if it is absent, live search
continues and `/health` reports `nutrition: missing`.

The October 2026 Foundation download URL returned an incomplete archive in
this environment, so that release is not yet imported; use the validated April
2026 archive until the USDA download is verified. Foundation, SR Legacy and
FNDDS releases listed above have all been validated and imported.
