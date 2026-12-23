import { Router } from 'express';
import { requireAdminKey } from '../shared/admin-auth.js';
import * as shopDb from '../../shop/db.js';
import {
  createAnalyticsEvent,
  getAnalyticsSummary,
  getProductAnalytics,
  getSearchAnalytics,
} from './shop-analytics.service.js';

export const shopAnalyticsRouter = Router();

shopAnalyticsRouter.post('/api/shop/analytics/event', async (req, res) => {
  const body = req.body || {};
  if (!body.eventType) {
    return res.status(400).json({ success: false, message: 'eventType is required' });
  }
  try {
    const event = createAnalyticsEvent(body);
    await shopDb.saveAnalyticsEvent(event);
    return res.status(201).json({ success: true, event });
  } catch (error) {
    console.error('[shop.analytics.event_persistence_error]', error);
    return res.status(503).json({ success: false, message: 'Analytics storage unavailable' });
  }
});

shopAnalyticsRouter.get('/api/admin/shop/analytics/summary', requireAdminKey, (_req, res) => {
  res.json({ success: true, summary: getAnalyticsSummary() });
});

shopAnalyticsRouter.get('/api/admin/shop/analytics/searches', requireAdminKey, (_req, res) => {
  res.json({ success: true, ...getSearchAnalytics() });
});

shopAnalyticsRouter.get('/api/admin/shop/analytics/products', requireAdminKey, (_req, res) => {
  res.json({ success: true, ...getProductAnalytics() });
});
