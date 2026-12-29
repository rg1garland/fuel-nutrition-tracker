BEGIN IMMEDIATE;

CREATE TABLE IF NOT EXISTS foods (
    fdc_id INTEGER PRIMARY KEY,
    data_type TEXT NOT NULL
        CHECK (data_type IN (
            'foundation_food',
            'sample_food',
            'market_acquisition',
            'sub_sample_food',
            'agricultural_acquisition',
            'sr_legacy',
            'fndds'
        )),
    description TEXT,
    publication_date TEXT,
    source_release TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS nutrients (
    nutrient_id INTEGER PRIMARY KEY,
    nutrient_number TEXT UNIQUE,
    name TEXT NOT NULL,
    unit_name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS food_nutrients (
    food_id INTEGER NOT NULL REFERENCES foods(fdc_id) ON DELETE CASCADE,
    nutrient_id INTEGER NOT NULL REFERENCES nutrients(nutrient_id),
    amount REAL NOT NULL,
    derivation_type TEXT NOT NULL CHECK (
        derivation_type IN (
            'lab_verified',
            'calculated',
            'literature',
            'imputed',
            'survey_derived',
            'unknown'
        )
    ),
    source_derivation_id INTEGER NOT NULL DEFAULT -1,
    source_derivation_code TEXT,
    source_derivation_description TEXT,
    PRIMARY KEY (food_id, nutrient_id, source_derivation_id)
);

CREATE TABLE IF NOT EXISTS food_portions (
    food_id INTEGER NOT NULL REFERENCES foods(fdc_id) ON DELETE CASCADE,
    sequence_number INTEGER NOT NULL,
    amount REAL NOT NULL CHECK (amount > 0),
    measure_unit_id INTEGER,
    measure_unit_name TEXT,
    portion_description TEXT,
    modifier TEXT,
    gram_weight REAL NOT NULL CHECK (gram_weight > 0),
    PRIMARY KEY (food_id, sequence_number)
);

CREATE INDEX IF NOT EXISTS idx_food_nutrients_by_nutrient
    ON food_nutrients (nutrient_id, food_id);

PRAGMA user_version = 1;
COMMIT;
