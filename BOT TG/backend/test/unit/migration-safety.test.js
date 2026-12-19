import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const migrationDir = fileURLToPath(new URL('../../../../../database/migrations/', import.meta.url));
const backendDir = fileURLToPath(new URL('../..', import.meta.url));

test('numbered SQL migrations keep constraint and trigger DDL rerunnable', async () => {
  const files = (await readdir(migrationDir)).filter((name) => /^\\d{3}_.*\\.sql$/.test(name)).sort();
  assert.ok(files.length > 0, 'Expected numbered SQL migrations');
  for (const name of files) {
    const sql = await readFile(new URL(name, `file://${migrationDir}/`), 'utf8');
    const lines = sql.split(/\\r?\\n/);
    for (let index = 0; index < lines.length; index += 1) {
      if (/^\\s*CREATE\\s+TRIGGER\\b/i.test(lines[index])) {
        const triggerName = lines[index].match(/^\\s*CREATE\\s+TRIGGER\\s+([a-z0-9_]+)/i)?.[1];
        assert.ok(triggerName, `${name}:${index + 1} trigger name is parseable`);
        const prefix = lines.slice(0, index).join('\\n');
        assert.match(prefix, new RegExp(`DROP\\\\s+TRIGGER\\\\s+IF\\\\s+EXISTS\\\\s+${triggerName}\\\\b`, 'i'), `${name}:${index + 1} must drop ${triggerName} before recreating it`);
      }
      if (/^\\s*ADD\\s+CONSTRAINT\\b/i.test(lines[index])) {
        const constraintName = lines[index].match(/^\\s*ADD\\s+CONSTRAINT\\s+([a-z0-9_]+)/i)?.[1];
        const prefix = lines.slice(0, index).join('\\n');
        const guarded = /pg_constraint/i.test(prefix) || new RegExp(`DROP\\\\s+CONSTRAINT\\\\s+IF\\\\s+EXISTS\\\\s+${constraintName}\\\\b`, 'i').test(prefix);
        assert.ok(guarded, `${name}:${index + 1} must guard ${constraintName} against reruns`);
      }
    }
  }
});

test('catalog listing and checkout share the exact channel-priority rule', async () => {
  const db = await readFile(new URL('../../src/shop/db.js', import.meta.url), 'utf8');
  assert.match(db, /const catalogListingOrder = /);
  assert.equal((db.match(/\\$\\{catalogListingOrder\\}/g) || []).length, 2);
  assert.match(db, /pcl\\.channel_id IN \\('website','kaspi'\\) ORDER BY \\$\\{catalogListingOrder\\}/);
  assert.match(db, /WHERE pcl\\.product_id=p\\.id AND pcl\\.channel_id IN \\('website','kaspi'\\)\\s+ORDER BY \\$\\{catalogListingOrder\\}/);
});
