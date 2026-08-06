import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as dotenv from 'dotenv';
import * as schema from './schema.js';

dotenv.config();

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/electricity_db';

let pool: pg.Pool | null = null;
let db: ReturnType<typeof drizzle> | null = null;
let isPostgresAvailable = false;

try {
  pool = new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 2000,
    max: 10,
  });
  db = drizzle(pool, { schema });
} catch (error: unknown) {
  const msg = error instanceof Error ? error.message : String(error);
  console.warn('⚠️  Failed to initialize PostgreSQL pool. Falling back to In-Memory store.');
  console.warn(`Reason: ${msg}`);
}

/** Await DB readiness before seeding or serving grid data */
export async function initDatabase(): Promise<void> {
  if (!pool) return;

  try {
    await pool.query('SELECT 1');
    isPostgresAvailable = true;
    console.log('⚡ Connected to PostgreSQL via Drizzle ORM successfully.');
  } catch (err: unknown) {
    isPostgresAvailable = false;
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('⚠️  PostgreSQL connection failed. Falling back to In-Memory store for grid simulation.');
    console.warn(`Reason: ${msg}`);
  }
}

export { db, pool, isPostgresAvailable };
