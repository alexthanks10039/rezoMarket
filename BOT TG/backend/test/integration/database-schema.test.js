import assert from 'node:assert/strict';
import { Client } from 'pg';
import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { addCartItem, getOrCreateCart, quoteCheckout, searchCatalog } from '../../src/shop/db.js';

const databaseUrl = process.env.DATABASE_URL;
const migrationDir = fileURLToPath(new URL('../../../../database/migrations/', import.meta.url));

test('PostgreSQL schema, constraints, triggers and transactional invariants', {
  skip: !databaseUrl,
}, async () => {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    const migrationCount = await client.query(
      'SELECT count(*)::int AS count FROM public.shop_schema_migrations',
    );
    const migrationFiles = (await readdir(migrationDir)).filter((name) => /^\d{3}_.*\.sql$/.test(name));
    assert.equal(
      migrationCount.rows[0].count,
      migrationFiles.length,
      'every numbered SQL migration must have exactly one ledger entry',
    );

    const expectedTables = [
      'shop_categories',
      'shop_products',
      'sales_channels',
      'product_channel_listings',
      'shop_orders',
      'shop_order_items',
      'shop_carts',
      'shop_cart_items',
      'product_selection_requests',
      'shop_analytics_events',
      'shop_content_pages',
      'shop_content_page_versions',
      'shop_admin_change_log',
      'shop_customers',
      'shop_customer_access_tokens',
      'shop_notification_outbox',
      'shop_customer_otp_challenges',
      'shop_customer_addresses',
      'shop_customer_favorites',
      'shop_manager_tasks',
      'catalog_import_batches',
      'catalog_import_rows',
      'catalog_category_mappings',
      'product_source_observations',
    ];
    const tables = await client.query(
      'SELECT tablename FROM pg_tables WHERE schemaname = $1',
      ['public'],
    );
    const actualTables = new Set(tables.rows.map((row) => row.tablename));
    for (const table of expectedTables) assert.ok(actualTables.has(table), `missing table: ${table}`);

    const requiredIndexes = [
      'uq_shop_orders_idempotency',
      'uq_shop_customer_default_address',
      'idx_shop_outbox_retry',
      'idx_shop_cart_items_session',
      'idx_shop_customer_tokens_active',
      'idx_shop_content_page_versions_page',
      'idx_shop_order_items_order_id',
      'idx_shop_order_items_product_id',
      'idx_shop_cart_items_product_id',
      'idx_catalog_import_rows_matched_product_id',
      'idx_catalog_category_mappings_category_id',
      'idx_product_source_observations_import_batch_id',
    ];
    const indexes = await client.query(
      'SELECT indexname FROM pg_indexes WHERE schemaname = $1',
      ['public'],
    );
    const actualIndexes = new Set(indexes.rows.map((row) => row.indexname));
    for (const index of requiredIndexes) assert.ok(actualIndexes.has(index), `missing index: ${index}`);

    const triggers = await client.query(
      `SELECT tgname FROM pg_trigger
       WHERE NOT tgisinternal AND tgname IN (
         'trg_shop_products_admin_history',
         'trg_shop_orders_admin_history',
         'trg_shop_cart_activity',
         'trg_shop_media_assets_admin_history'
       )`,
    );
    assert.equal(triggers.rows.length, 4, 'required audit and cart activity triggers must exist');

    const categoryId = 'db-it-category';
    const productId = 'db-it-product';
    const cartSessionId = 'db-it-cart';
    const orderId = 'db-it-order';
    const idempotencyKey = 'db-it-idempotency';

    await client.query('BEGIN');
    try {
      await client.query(
        'INSERT INTO shop_categories(id,title,slug) VALUES($1,$2,$3)',
        [categoryId, 'DB integration category', 'db-it-category'],
      );
      await client.query(
        `INSERT INTO shop_products(id,category_id,title,slug,sku,is_active,is_demo)
         VALUES($1,$2,$3,$4,$5,true,false)`,
        [productId, categoryId, 'DB integration product', 'db-it-product', 'DB-IT-1'],
      );
      await client.query(
        `INSERT INTO shop_carts(session_id,id) VALUES($1,$2)`,
        [cartSessionId, 'db-it-cart-id'],
      );

      const cartBefore = await client.query(
        'UPDATE shop_carts SET updated_at = now() - interval \'1 day\' WHERE session_id=$1 RETURNING updated_at',
        [cartSessionId],
      );
      await client.query(
        'INSERT INTO shop_cart_items(id,session_id,product_id,quantity) VALUES($1,$2,$3,1)',
        ['db-it-cart-item', cartSessionId, productId],
      );
      const cartAfter = await client.query(
        'SELECT updated_at FROM shop_carts WHERE session_id=$1',
        [cartSessionId],
      );
      assert.ok(
        new Date(cartAfter.rows[0].updated_at) > new Date(cartBefore.rows[0].updated_at),
        'cart activity trigger must update parent timestamp',
      );

      const insertedOrder = await client.query(
        `INSERT INTO shop_orders(id,customer_name,phone,status,currency,total_amount,idempotency_key)
         VALUES($1,'DB integration','77000000000','new','KZT',100,$2)
         ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL
         DO NOTHING RETURNING id`,
        [orderId, idempotencyKey],
      );
      const duplicateOrder = await client.query(
        `INSERT INTO shop_orders(id,customer_name,phone,status,currency,total_amount,idempotency_key)
         VALUES('db-it-order-duplicate','DB integration','77000000000','new','KZT',100,$1)
         ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL
         DO NOTHING RETURNING id`,
        [idempotencyKey],
      );
      assert.equal(insertedOrder.rowCount, 1);
      assert.equal(duplicateOrder.rowCount, 0, 'idempotency unique index must reject duplicate checkout keys');

      const audit = await client.query(
        `SELECT action FROM shop_admin_change_log
         WHERE entity_type='product' AND entity_id=$1 ORDER BY created_at`,
        [productId],
      );
      assert.ok(audit.rows.some((row) => row.action === 'insert'), 'product audit trigger must write history');

      await assert.rejects(
        client.query(
          'INSERT INTO shop_cart_items(id,session_id,product_id,quantity) VALUES($1,$2,$3,0)',
          ['db-it-invalid-qty', cartSessionId, productId],
        ),
        (error) => error.code === '23514',
        'cart quantity CHECK constraint must reject zero',
      );

      await client.query('ROLLBACK');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }

    const rolledBack = await client.query(
      'SELECT count(*)::int AS count FROM shop_products WHERE id=$1',
      [productId],
    );
    assert.equal(rolledBack.rows[0].count, 0, 'failed test transaction must leave no fixture data');

    const channelProductId = 'db-it-channel-product';
    const channelSlug = 'db-it-channel-product';
    const channelSessionId = 'db-it-channel-cart';
    await client.query(
      `INSERT INTO shop_products(id,title,slug,sku,is_active,is_demo)
       VALUES($1,'Channel priority fixture',$2,'DB-IT-CHANNEL-SKU',true,false)`,
      [channelProductId, channelSlug],
    );
    await client.query(
      `INSERT INTO product_channel_listings(product_id,channel_id,price,currency,stock_quantity,sync_status)
       VALUES($1,'website',125,'KZT',8,'active'),($1,'kaspi',150,'KZT',8,'active')`,
      [channelProductId],
    );

    try {
      const catalog = await searchCatalog({ q: 'DB-IT-CHANNEL-SKU', limit: 5 });
      assert.equal(catalog.items.length, 1);
      assert.equal(catalog.items[0].price, 125, 'catalog must prioritize the priced website listing');
      const quote = await quoteCheckout([{ productId: channelSlug, quantity: 1 }]);
      assert.equal(quote.ok, true);
      assert.equal(quote.lines[0].unitPrice, 125, 'checkout must use the same website listing');
      await getOrCreateCart(channelSessionId);
      const cart = await addCartItem(channelSessionId, channelSlug, 1);
      assert.equal(cart.items[0].price, 125, 'cart must use the same website listing');
    } finally {
      await client.query('DELETE FROM shop_carts WHERE session_id=$1', [channelSessionId]);
      await client.query('DELETE FROM shop_products WHERE id=$1', [channelProductId]);
    }
  } finally {
    await client.end();
  }
});
