import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const source = async (relativePath) => readFile(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8');
const routes = (text, routerName) => [...text.matchAll(new RegExp(routerName + "\\.(get|post|put|patch|delete)\\(['\"`]([^'\"`]+)['\"`]", 'g'))]
  .map((match) => ({ method: match[1].toUpperCase(), path: match[2] }));
const normalize = (path) => path.replace(/:[^/]+/g, ':param');

test('shop, P2 admin and P3 routers do not register duplicate method/path pairs', async () => {
  const [shop, p2, p3] = await Promise.all([
    source('../../src/shop/routes.js'),
    source('../../src/shop/admin-p2.routes.js'),
    source('../../src/p3.routes.js'),
  ]);
  const groups = [
    { name: 'shopRouter', items: routes(shop, 'shopRouter') },
    { name: 'adminP2Router', items: routes(p2, 'adminP2Router') },
    { name: 'p3Router', items: routes(p3, 'p3Router') },
  ];
  const overlaps = [];
  for (let left = 0; left < groups.length; left += 1) {
    for (let right = left + 1; right < groups.length; right += 1) {
      for (const a of groups[left].items) {
        for (const b of groups[right].items) {
          if (a.method === b.method && normalize(a.path) === normalize(b.path)) {
            overlaps.push(groups[left].name + ' / ' + groups[right].name + ': ' + a.method + ' ' + a.path);
          }
        }
      }
    }
  }
  assert.deepEqual(overlaps, []);
});

test('P3 commerce handlers are mounted before legacy shop handlers', async () => {
  const index = await source('../../src/index.js');
  assert.ok(index.indexOf('app.use(p3Router)') >= 0);
  assert.ok(index.indexOf('app.use(shopRouter)') >= 0);
  assert.ok(index.indexOf('app.use(p3Router)') < index.indexOf('app.use(shopRouter)'));
});
