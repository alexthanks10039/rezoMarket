import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

const { Pool } = pg;
const migrationsDir = process.env.MIGRATIONS_DIR || '/app/migrations';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required to apply REZO MARKET migrations');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 1,
  connectionTimeoutMillis: 10000,
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const run = async () => {
  let connected = false;
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    try {
      await pool.query('SELECT 1');
      connected = true;
      break;
    } catch (error) {
      if (attempt === 20) throw error;
      console.warn(`[migrations] PostgreSQL not ready (attempt ${attempt}/20): ${error.message}`);
      await sleep(3000);
    }
  }

  if (!connected) throw new Error('PostgreSQL connection could not be established');

  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_schema_migrations (
      filename text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const files = (await fs.readdir(migrationsDir))
    .filter((name) => /^[0-9]{3}_/.test(name) && name.endsWith('.sql'))
    .sort();

  if (!files.length) {
    throw new Error(`No numbered SQL migrations found in ${migrationsDir}`);
  }

  for (const filename of files) {
    const applied = await pool.query(
      'SELECT 1 FROM app_schema_migrations WHERE filename = $1',
      [filename],
    );
    if (applied.rowCount) {
      console.info(`[migrations] already applied: ${filename}`);
      continue;
    }

    const sql = await fs.readFile(path.join(migrationsDir, filename), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query(
        'INSERT INTO app_schema_migrations(filename) VALUES($1)',
        [filename],
      );
      await client.query('COMMIT');
      console.info(`[migrations] applied: ${filename}`);
    } catch (error) {
      await client.query('ROLLBACK');
      console.error(`[migrations] failed: ${filename}`, error);
      throw error;
    } finally {
      client.release();
    }
  }
};

try {
  await run();
} finally {
  await pool.end();
}
