BEGIN IMMEDIATE;

CREATE VIRTUAL TABLE IF NOT EXISTS foods_fts USING fts5(
    description,
    content = 'foods',
    content_rowid = 'fdc_id',
    tokenize = 'unicode61 remove_diacritics 2'
);

CREATE TRIGGER IF NOT EXISTS foods_fts_after_insert
AFTER INSERT ON foods
BEGIN
    INSERT INTO foods_fts (rowid, description)
    VALUES (new.fdc_id, new.description);
END;

CREATE TRIGGER IF NOT EXISTS foods_fts_after_delete
AFTER DELETE ON foods
BEGIN
    INSERT INTO foods_fts (foods_fts, rowid, description)
    VALUES ('delete', old.fdc_id, old.description);
END;

CREATE TRIGGER IF NOT EXISTS foods_fts_after_description_update
AFTER UPDATE OF description ON foods
BEGIN
    INSERT INTO foods_fts (foods_fts, rowid, description)
    VALUES ('delete', old.fdc_id, old.description);
    INSERT INTO foods_fts (rowid, description)
    VALUES (new.fdc_id, new.description);
END;

INSERT INTO foods_fts (foods_fts) VALUES ('rebuild');

PRAGMA user_version = 2;
COMMIT;
