import test from 'node:test';
import assert from 'node:assert/strict';
import { createKaspiJobPreviewBatchId } from '../../src/shop/catalog-import.service.js';

test('Kaspi job preview batch ID is stable for the same job cursor', () => {
  const input = { jobId: 'kaspi_job_example', page: 3, productOffset: 6 };
  assert.equal(createKaspiJobPreviewBatchId(input), createKaspiJobPreviewBatchId(input));
});

test('Kaspi job preview batch ID changes when the cursor changes', () => {
  const base = { jobId: 'kaspi_job_example', page: 3, productOffset: 6 };
  assert.notEqual(
    createKaspiJobPreviewBatchId(base),
    createKaspiJobPreviewBatchId({ ...base, productOffset: 7 }),
  );
  assert.notEqual(
    createKaspiJobPreviewBatchId(base),
    createKaspiJobPreviewBatchId({ ...base, page: 4, productOffset: 0 }),
  );
});

test('Kaspi job preview batch ID rejects incomplete cursor data', () => {
  assert.throws(() => createKaspiJobPreviewBatchId({ jobId: 'job', page: -1, productOffset: 0 }));
  assert.throws(() => createKaspiJobPreviewBatchId({ jobId: '', page: 0, productOffset: 0 }));
});
