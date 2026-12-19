import test from 'node:test';
import assert from 'node:assert/strict';

test('production database methods fail closed instead of returning memory-fallback sentinel', async () => {
  const original = {
    nodeEnv: process.env.NODE_ENV,
    vercelEnv: process.env.VERCEL_ENV,
    rezoEnvironment: process.env.REZO_ENVIRONMENT,
    databaseUrl: process.env.DATABASE_URL,
  };
  delete process.env.DATABASE_URL;
  process.env.NODE_ENV = 'production';
  process.env.REZO_ENVIRONMENT = 'production';
  try {
    const db = await import(`../../src/shop/db.js?fail-closed-${Date.now()}`);
    await assert.rejects(db.listCategories(), /DATABASE_URL is required/);
  } finally {
    if (original.nodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = original.nodeEnv;
    if (original.vercelEnv === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = original.vercelEnv;
    if (original.rezoEnvironment === undefined) delete process.env.REZO_ENVIRONMENT; else process.env.REZO_ENVIRONMENT = original.rezoEnvironment;
    if (original.databaseUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = original.databaseUrl;
  }
});
