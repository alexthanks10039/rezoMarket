import { Router } from 'express';
import { requireAdminKey } from '../shared/admin-auth.js';
import { rebuildCatalogIndex, searchCatalog } from './opensearch.service.js';
import * as shopDb from '../../shop/db.js';

export const searchRouter = Router();

searchRouter.get('/api/shop/search', async (req, res) => {
  try {
    const databaseResult = await shopDb.searchCatalog(req.query || {});
    if (databaseResult) return res.json({ success:true, ...databaseResult });
    const result = await searchCatalog(req.query || {});
    return res.json({ success:true, ...result });
  } catch (error) {
    console.error('[shop.search.error]', error);
    return res.status(503).json({ success:false, message:'Search unavailable' });
  }
});

searchRouter.post('/api/admin/shop/search/reindex', requireAdminKey, async (_req, res) => {
  try {
    const result = await rebuildCatalogIndex();
    res.status(202).json({ success: true, ...result });
  } catch (error) {
    console.error('[shop.search.reindex_error]', error);
    res.status(500).json({ success: false, message: 'Search reindex failed' });
  }
});

