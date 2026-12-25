import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

const { Pool } = pg;
const migrationsDir = process.env.MIGRATIONS_DIR || '/app/migrations';
const lockKey = [184321, 1];

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required to apply REZO MARKET migrations');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 1,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 10000,
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const connectWithRetry = async () => {
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    let client;
    try {
      client = await pool.connect();
      await client.query('SELECT 1');
      return client;
    } catch (error) {
      client?.release();
      if (attempt === 20) throw error;
      console.warn(`[migrations] PostgreSQL not ready (attempt ${attempt}/20): ${error.message}`);
      await sleep(3000);
    }
  }
  throw new Error('PostgreSQL connection could not be established');
};

const run = async () => {
  const client = await connectWithRetry();
  let lockAcquired = false;

  try {
    await client.query('SELECT pg_advisory_lock($1, $2)', lockKey);
    lockAcquired = true;

    const expectedDatabaseName = process.env.EXPECTED_DATABASE_NAME || 'svet_ai_db';
    const databaseIdentity = await client.query('SELECT current_database() AS database');
    if (databaseIdentity.rows[0].database !== expectedDatabaseName) {
      throw new Error(`Refusing to migrate database "${databaseIdentity.rows[0].database}"; expected "${expectedDatabaseName}"`);
    }

    await client.query(`
      CREATE TABLE IF NOT EXISTS public.app_schema_migrations (
        filename text PRIMARY KEY,
        checksum text,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await client.query(
      'ALTER TABLE public.app_schema_migrations ADD COLUMN IF NOT EXISTS checksum text',
    );

    const files = (await fs.readdir(migrationsDir))
      .filter((name) => /^[0-9]{3}_[a-z0-9_-]+\.sql$/i.test(name))
      .sort();

    if (!files.length) {
      throw new Error(`No numbered SQL migrations found in ${migrationsDir}`);
    }

    let appliedCount = 0;
    let skippedCount = 0;

    for (const filename of files) {
      const filePath = path.join(migrationsDir, filename);
      const sql = await fs.readFile(filePath, 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const applied = await client.query(
        'SELECT checksum FROM public.app_schema_migrations WHERE filename = $1',
        [filename],
      );

      if (applied.rowCount) {
        const previousChecksum = applied.rows[0].checksum;
        if (previousChecksum && previousChecksum !== checksum) {
          throw new Error(
            `Applied migration was modified: ${filename}. Add a new migration instead of editing an applied file.`,
          );
        }
        if (!previousChecksum) {
          await client.query(
            'UPDATE public.app_schema_migrations SET checksum = $2 WHERE filename = $1 AND checksum IS NULL',
            [filename, checksum],
          );
          console.info(`[migrations] recorded checksum for legacy migration: ${filename}`);
        } else {
          console.info(`[migrations] already applied: ${filename}`);
        }
        skippedCount += 1;
        continue;
      }

      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query(
          'INSERT INTO public.app_schema_migrations(filename, checksum) VALUES($1, $2)',
          [filename, checksum],
        );
        await client.query('COMMIT');
        appliedCount += 1;
        console.info(`[migrations] applied: ${filename}`);
      } catch (error) {
        await client.query('ROLLBACK');
        console.error(`[migrations] failed: ${filename}`, error);
        throw error;
      }
    }

    const verification = await client.query(`
      SELECT
        to_regclass('public.shop_products') IS NOT NULL AS shop_products,
        to_regclass('public.shop_categories') IS NOT NULL AS shop_categories,
        to_regclass('public.product_channel_listings') IS NOT NULL AS product_channel_listings,
        to_regclass('public.catalog_import_batches') IS NOT NULL AS catalog_import_batches,
        COUNT(*)::int AS migrations_applied
      FROM public.app_schema_migrations
    `);
    const state = verification.rows[0];
    const missing = ['shop_products', 'shop_categories', 'product_channel_listings', 'catalog_import_batches']
      .filter((table) => state[table] !== true);
    if (missing.length) {
      throw new Error(`Database schema is incomplete after migrations. Missing: ${missing.join(', ')}`);
    }

    console.info(
      `[migrations] complete: ${state.migrations_applied} recorded, ${appliedCount} applied, ${skippedCount} already present`,
    );
  } finally {
    if (lockAcquired) {
      try {
        await client.query('SELECT pg_advisory_unlock($1, $2)', lockKey);
      } catch (error) {
        console.warn(`[migrations] could not release advisory lock: ${error.message}`);
      }
    }
    client.release();
  }
};

try {
  await run();
} finally {
  await pool.end();
}
