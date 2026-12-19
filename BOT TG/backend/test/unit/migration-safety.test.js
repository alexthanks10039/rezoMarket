import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const migrationDir = fileURLToPath(new URL('../../../../database/migrations/', import.meta.url));

test('numbered SQL migrations keep constraint and trigger DDL rerunnable', async () => {
  const files = (await readdir(migrationDir)).filter((name) => /^\d{3}_.*\.sql$/.test(name)).sort();
  assert.ok(files.length > 0, 'Expected numbered SQL migrations');
  for (const name of files) {
    const sql = await readFile(new URL(name, pathToFileURL(migrationDir + '/')), 'utf8');
    const lines = sql.split(/\r?\n/);
    for (let index = 0; index < lines.length; index += 1) {
      if (/^\s*CREATE\s+TRIGGER\b/i.test(lines[index])) {
        const triggerName = lines[index].match(/^\s*CREATE\s+TRIGGER\s+([a-z0-9_]+)/i)?.[1];
        assert.ok(triggerName, `${name}:${index + 1} trigger name is parseable`);
        const prefix = lines.slice(0, index).join('\n');
        assert.ok(prefix.includes(`DROP TRIGGER IF EXISTS ${triggerName}`), `${name}:${index + 1} must drop ${triggerName} before recreating it`);
      }
      if (/^\s*ADD\s+CONSTRAINT\b/i.test(lines[index])) {
        const constraintName = lines[index].match(/^\s*ADD\s+CONSTRAINT\s+([a-z0-9_]+)/i)?.[1];
        const prefix = lines.slice(0, index).join('\n');
        const guarded = prefix.includes('pg_constraint') || prefix.includes(`DROP CONSTRAINT IF EXISTS ${constraintName}`);
        assert.ok(guarded, `${name}:${index + 1} must guard ${constraintName} against reruns`);
      }
    }
  }
});

test('catalog listing and checkout share the exact channel-priority rule', async () => {
  const db = await readFile(new URL('../../src/shop/db.js', import.meta.url), 'utf8');
  assert.ok(db.includes('const catalogListingOrder = '));
  assert.equal(db.split('${catalogListingOrder}').length - 1, 2);
  assert.ok(db.includes("CASE WHEN pcl.channel_id='website' AND (pcl.price IS NOT NULL OR pcl.external_url IS NOT NULL) THEN 0 WHEN pcl.channel_id='kaspi' THEN 1 ELSE 2 END"));
});
