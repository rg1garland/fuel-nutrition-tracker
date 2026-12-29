import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { parseUsdaPortions } from './portions.js';
import { nutrientKey, parseUsdaFood } from './usda.js';
import type { Food, Serving } from './types.js';
import { distance, searchWords, spellings } from './words.js';

/** Every reference food whose name has the words. Which ones are worth showing is decided in `search`, on the names alone. */
const MATCH_SQL = `
  SELECT f.fdc_id AS fdcId, f.data_type AS dataType, f.description AS description, f.source_release AS release,
    (SELECT count(*) FROM food_portions p WHERE p.food_id = f.fdc_id) AS portions
  FROM foods_fts
  JOIN foods f ON f.fdc_id = foods_fts.rowid
  WHERE foods_fts MATCH ?
    AND f.data_type IN ('foundation_food', 'sr_legacy', 'fndds')
`;

const NUTRIENTS_SQL = `
  SELECT n.nutrient_number AS nutrientNumber, fn.amount AS value, fn.derivation_type AS method
  FROM food_nutrients fn
  JOIN nutrients n ON n.nutrient_id = fn.nutrient_id
  WHERE fn.food_id = ?
  ORDER BY n.nutrient_id
`;

const PORTIONS_SQL = `
  SELECT amount, gram_weight AS gramWeight, modifier, portion_description AS portionDescription, measure_unit_name AS unit
  FROM food_portions
  WHERE food_id = ?
  ORDER BY sequence_number
`;

function toMatchQuery(words: string[]): string | null {
  return words.length > 0 ? words.map((word) => `(${spellings(word).map((s) => `"${s}"*`).join(' OR ')})`).join(' AND ') : null;
}

function apiDataType(dataType: string): string {
  if (dataType === 'foundation_food') return 'Foundation';
  if (dataType === 'sr_legacy') return 'SR Legacy';
  return 'Survey (FNDDS)';
}

/** Adds how many of the food's values were measured, estimated, or have no stated method. */
function withMethods(food: Food, rows: { nutrientNumber: string; value: number; method: string }[]): Food {
  if (!food.origin) return food;
  const methods = new Map<string, string>();
  for (const r of rows) {
    const key = nutrientKey(r.nutrientNumber);
    // The parser may prefer one of several rows for a nutrient; count the one it used.
    if (key && (!methods.has(key) || food.per100g[key] === r.value)) methods.set(key, r.method);
  }
  const all = [...methods.values()];
  const measured = all.filter((m) => m === 'lab_verified').length;
  const unstated = all.filter((m) => m === 'unknown').length;
  return { ...food, origin: { ...food.origin, measured, estimated: all.length - measured - unstated, unstated } };
}

/** Read-only access to the local USDA reference catalog. */
export class NutritionCatalog {
  private readonly db: DatabaseSync;
  private readonly matches: ReturnType<DatabaseSync['prepare']>;
  private readonly nutrients: ReturnType<DatabaseSync['prepare']>;
  private readonly portionRows: ReturnType<DatabaseSync['prepare']>;

  constructor(path: string) {
    if (!existsSync(path)) throw new Error(`Nutrition database not found: ${path}`);
    this.db = new DatabaseSync(path, { readOnly: true });
    try {
      this.db.exec('PRAGMA query_only = ON');
      const version = this.db.prepare('PRAGMA user_version').get() as { user_version: number };
      if (version.user_version < 2) {
        throw new Error(`Nutrition database schema ${version.user_version} is not searchable; import migrations first.`);
      }
      this.matches = this.db.prepare(MATCH_SQL);
      this.nutrients = this.db.prepare(NUTRIENTS_SQL);
      this.portionRows = this.db.prepare(PORTIONS_SQL);
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  search(query: string, limit = 25): Food[] {
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new RangeError('Nutrition search limit must be between 1 and 50.');
    }
    const words = searchWords(query.normalize('NFKD').replace(/\p{M}/gu, ''));
    const matchQuery = toMatchQuery(words);
    if (!matchQuery) return [];

    const ranked = this.matches.all(matchQuery).map((row) => {
      if (typeof row.fdcId !== 'number' || typeof row.dataType !== 'string') {
        throw new Error('Nutrition database returned an invalid food row.');
      }
      const description = typeof row.description === 'string' ? row.description : '';
      return { fdcId: row.fdcId, dataType: apiDataType(row.dataType), release: String(row.release ?? ''), description, portions: Number(row.portions), distance: distance(description, words) };
    });
    // Plainest food first; between equals, the one with more household sizes is the more useful to log.
    ranked.sort((a, b) => a.distance - b.distance || b.portions - a.portions || a.description.length - b.description.length || a.fdcId - b.fdcId);

    const out: Food[] = [];
    for (const { fdcId, dataType, release, description } of ranked) {
      const foodNutrients = this.nutrients.all(fdcId) as { nutrientNumber: string; value: number; method: string }[];
      const food = parseUsdaFood({ fdcId, dataType, description, foodNutrients, publishedDate: release });
      // Some Foundation entries list no energy; they cannot be logged, so they must not use up a place.
      if (food && food.per100g.calories !== undefined) out.push(withMethods(food, foodNutrients));
      if (out.length === limit) break;
    }
    return out;
  }

  /** Household portions ("1 large", "1 cup") for one food. */
  portions(fdcId: number): Serving[] {
    const rows = this.portionRows.all(fdcId) as { amount: number; gramWeight: number; modifier: string | null; portionDescription: string | null; unit: string | null }[];
    return parseUsdaPortions({
      foodPortions: rows.map((r) => ({ amount: r.amount, gramWeight: r.gramWeight, modifier: r.modifier ?? undefined, portionDescription: r.portionDescription ?? undefined, measureUnit: { name: r.unit ?? undefined } })),
    });
  }

  close(): void {
    this.db.close();
  }
}
