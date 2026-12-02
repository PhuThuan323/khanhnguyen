import test from 'node:test';
import assert from 'node:assert/strict';
import { cachedLink, chunkIds, clearMediaLinkCache, missingIds, nextRefreshIn, rememberLinks, rememberMisses } from './mediaLinks.js';

test('signed image links are reused until shortly before they expire', () => {
  clearMediaLinkCache();
  const now = 1_700_000_000_000;
  rememberLinks([{ id: 'clphoto01', url: 'https://cdn.example/a', expiresAt: new Date(now + 10 * 60_000).toISOString() }], 'thumb', 'rev-1', now);
  assert.equal(cachedLink('clphoto01', 'thumb', 'rev-1', now), 'https://cdn.example/a');
  assert.deepEqual(missingIds(['clphoto01', 'clphoto02'], 'thumb', 'rev-1', now), ['clphoto02']);
  assert.equal(cachedLink('clphoto01', 'thumb', 'rev-2', now), undefined);
  assert.equal(cachedLink('clphoto01', 'thumb', 'rev-1', now + 9 * 60_000 + 1), undefined);
});

test('a photo the server omits is not requested again in a loop', () => {
  clearMediaLinkCache();
  const now = 1_700_000_000_000;
  rememberMisses(['clphoto01', 'clphoto02'], [{ id: 'clphoto01', url: 'https://cdn.example/a', expiresAt: new Date(now + 10 * 60_000).toISOString() }], 'thumb', '', now);
  assert.equal(cachedLink('clphoto02', 'thumb', '', now), '');
  assert.deepEqual(missingIds(['clphoto01', 'clphoto02'], 'thumb', '', now), []);
  assert.equal(nextRefreshIn(['clphoto02'], 'thumb', '', now), 60_000);
});

test('link requests are split into bounded batches', () => {
  assert.deepEqual(chunkIds(['a', 'a', 'b', 'c'], 2), [['a', 'b'], ['c']]);
});
