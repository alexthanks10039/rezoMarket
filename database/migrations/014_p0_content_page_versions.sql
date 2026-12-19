-- P0: versioned shop content with optimistic concurrency and safe restore.
-- Additive and safe to apply repeatedly on the isolated Preview database only.

ALTER TABLE shop_content_pages
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS shop_content_page_versions (
  id bigserial PRIMARY KEY,
  page_id text NOT NULL REFERENCES shop_content_pages(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version > 0),
  snapshot jsonb NOT NULL,
  created_by text NOT NULL DEFAULT 'admin',
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(page_id, version)
);

CREATE INDEX IF NOT EXISTS idx_shop_content_page_versions_page
  ON shop_content_page_versions(page_id, version DESC);

INSERT INTO shop_content_page_versions(page_id,version,snapshot,created_by,note,created_at)
SELECT id,version,jsonb_build_object(
  'title',title,'slug',slug,'content',content,'seo_title',seo_title,
  'seo_description',seo_description,'publication_status',publication_status,
  'is_active',is_active,'published_at',published_at
),'system','Начальный снимок перед включением версионирования',updated_at
FROM shop_content_pages
ON CONFLICT(page_id,version) DO NOTHING;
