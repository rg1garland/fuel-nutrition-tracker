import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { NutritionCatalog } from './nutritionDb.js';

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function makeCatalogPath(): string {
  const directory = mkdtempSync(join(tmpdir(), 'fuel-nutrition-'));
  temporaryDirectories.push(directory);
  const path = join(directory, 'nutrition.db');
  const db = new DatabaseSync(path);
  try {
    db.exec(`
      CREATE TABLE foods (
        fdc_id INTEGER PRIMARY KEY,
        data_type TEXT NOT NULL,
        description TEXT,
        publication_date TEXT,
        source_release TEXT NOT NULL
      );
      CREATE TABLE nutrients (
        nutrient_id INTEGER PRIMARY KEY,
        nutrient_number TEXT UNIQUE,
        name TEXT NOT NULL,
        unit_name TEXT NOT NULL
      );
      CREATE TABLE food_nutrients (
        food_id INTEGER NOT NULL,
        nutrient_id INTEGER NOT NULL,
        amount REAL NOT NULL,
        derivation_type TEXT NOT NULL,
        source_derivation_id INTEGER NOT NULL DEFAULT -1,
        source_derivation_code TEXT,
        source_derivation_description TEXT,
        PRIMARY KEY (food_id, nutrient_id, source_derivation_id)
      );
      CREATE TABLE food_portions (
        food_id INTEGER NOT NULL,
        sequence_number INTEGER NOT NULL,
        amount REAL NOT NULL,
        measure_unit_id INTEGER,
        measure_unit_name TEXT,
        portion_description TEXT,
        modifier TEXT,
        gram_weight REAL NOT NULL,
        PRIMARY KEY (food_id, sequence_number)
      );
      CREATE VIRTUAL TABLE foods_fts USING fts5(
        description,
        content = 'foods',
        content_rowid = 'fdc_id',
        tokenize = 'unicode61 remove_diacritics 2'
      );
      PRAGMA user_version = 2;
    `);
    db.prepare('INSERT INTO nutrients VALUES (?, ?, ?, ?)').run(1008, '208', 'Energy', 'KCAL');
    db.prepare('INSERT INTO nutrients VALUES (?, ?, ?, ?)').run(1003, '203', 'Protein', 'G');
    db.prepare('INSERT INTO nutrients VALUES (?, ?, ?, ?)').run(1005, '205', 'Carbohydrate', 'G');
    db.prepare('INSERT INTO nutrients VALUES (?, ?, ?, ?)').run(1004, '204', 'Total lipid', 'G');
    const insertFood = db.prepare('INSERT INTO foods VALUES (?, ?, ?, ?, ?)');
    insertFood.run(1, 'foundation_food', 'Oats, rolled', null, '2026-04-30');
    insertFood.run(2, 'sr_legacy', 'Oats, whole grain', null, '2018-04');
    insertFood.run(3, 'sample_food', 'Oats, sample', null, '2026-04-30');
    insertFood.run(4, 'foundation_food', 'Spinach, raw', null, '2026-04-30');
    insertFood.run(5, 'sr_legacy', 'Bananas, raw', null, '2018-04');
    insertFood.run(6, 'fndds', 'Lasagna with meat', null, '2024-10-31');
    insertFood.run(7, 'sr_legacy', 'Bread, egg', null, '2018-04');
    insertFood.run(8, 'fndds', 'Egg, whole, raw', null, '2024-10-31');
    insertFood.run(9, 'sr_legacy', 'Egg, whole, raw, fresh', null, '2018-04');
    insertFood.run(10, 'foundation_food', 'Egg, dry', null, '2026-04-30');
    const insertPortion = db.prepare('INSERT INTO food_portions VALUES (?, ?, 1, null, ?, null, ?, ?)');
    insertPortion.run(9, 1, 'undetermined', 'large', 50);
    insertPortion.run(9, 2, 'undetermined', 'extra large', 56);
    insertPortion.run(8, 1, 'egg', '60710', 50);
    db.exec("INSERT INTO foods_fts (foods_fts) VALUES ('rebuild')");
    const insertNutrient = db.prepare(
      'INSERT INTO food_nutrients (food_id, nutrient_id, amount, derivation_type) VALUES (?, ?, ?, ?)',
    );
    for (const [foodId, nutrientId, amount] of [
      [1, 1008, 389], [1, 1003, 16.9], [1, 1005, 66.3], [1, 1004, 6.9],
      [2, 1008, 380], [2, 1003, 13.2], [2, 1005, 67.7], [2, 1004, 6.5],
      [3, 1008, 400], [3, 1003, 10], [3, 1005, 70], [3, 1004, 8],
      [4, 1008, 23], [4, 1003, 2.9], [4, 1005, 3.6], [4, 1004, 0.4],
      [5, 1008, 89], [5, 1003, 1.1], [5, 1005, 22.8], [5, 1004, 0.3],
      [7, 1008, 287], [7, 1003, 9.5], [7, 1005, 47.8], [7, 1004, 6],
      [8, 1008, 143], [8, 1003, 12.4], [8, 1005, 1], [8, 1004, 9.9],
      [9, 1008, 143], [9, 1003, 12.6], [9, 1005, 0.7], [9, 1004, 9.5],
      [10, 1003, 48], [10, 1005, 1], [10, 1004, 43],
      [6, 1008, 130], [6, 1003, 6.5], [6, 1005, 15], [6, 1004, 4.2],
    ]) {
      insertNutrient.run(foodId, nutrientId, amount, foodId === 9 && nutrientId === 1003 ? 'lab_verified' : foodId === 9 && nutrientId === 1008 ? 'calculated' : 'unknown');
    }
  } finally {
    db.close();
  }
  return path;
}

describe('local nutrition catalog', () => {
  it('searches indexed reference foods and maps nutrients through the existing USDA parser', () => {
    const catalog = new NutritionCatalog(makeCatalogPath());
    try {
      const results = catalog.search('rolled oats');
      expect(results).toHaveLength(1);
      expect(results[0]).toMatchObject({
        id: 'usda:1',
        source: 'usda',
        quality: 'verified',
        name: 'Oats, rolled',
        per100g: { calories: 389, protein: 16.9, carbs: 66.3, fat: 6.9 },
      });
      expect(catalog.search('oats').map((food) => food.id)).toEqual(['usda:1', 'usda:2']);
      expect(catalog.search('spinach')[0]?.id).toBe('usda:4');
      expect(catalog.search('banana')[0]?.id).toBe('usda:5');
      expect(catalog.search('lasagna')[0]).toMatchObject({
        id: 'usda:6',
        quality: 'verified',
        name: 'Lasagna with meat',
      });
      expect(catalog.search('!!!')).toEqual([]);
      expect(() => catalog.search('oats', 51)).toThrow(RangeError);
    } finally {
      catalog.close();
    }
  });

  it('puts the plain food first, ignores a size word, matches plurals, and leaves out foods with no calories', () => {
    const catalog = new NutritionCatalog(makeCatalogPath());
    try {
      for (const q of ['egg', 'eggs', 'large egg', 'extra large eggs']) {
        expect(catalog.search(q).map((f) => f.id), q).toEqual(['usda:9', 'usda:8', 'usda:7']);
      }
      expect(catalog.search('egg', 1).map((f) => f.id)).toEqual(['usda:9']);
      expect(catalog.portions(9)).toEqual([{ label: '1 large (50 g)', grams: 50 }, { label: '1 extra large (56 g)', grams: 56 }]);
      expect(catalog.portions(1)).toEqual([]);
      expect(catalog.search('egg')[0]?.origin).toEqual({ dataset: 'sr_legacy', release: '2018-04', measured: 1, estimated: 1, unstated: 2 });
      expect(catalog.search('lasagna')[0]?.origin).toMatchObject({ dataset: 'survey', measured: 0, estimated: 0 });
    } finally {
      catalog.close();
    }
  });

  it('does not create a missing database file', () => {
    const directory = mkdtempSync(join(tmpdir(), 'fuel-nutrition-'));
    temporaryDirectories.push(directory);
    const path = join(directory, 'missing.db');

    expect(() => new NutritionCatalog(path)).toThrow(/Nutrition database not found/);
  });
});
