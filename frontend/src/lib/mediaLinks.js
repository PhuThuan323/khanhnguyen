const cache = new Map();

export function mediaCacheKey(size, id, revision = '') {
  return `${size}:${id}:${revision}`;
}

export function clearMediaLinkCache() {
  cache.clear();
}

export function rememberLinks(items, size, revision = '', now = Date.now()) {
  let count = 0;
  for (const item of items || []) {
    if (!item?.id) continue;
    const expiresAt = Date.parse(item.expiresAt);
    cache.set(mediaCacheKey(size, item.id, revision), {
      url: item.url || '',
      expiresAt: Number.isFinite(expiresAt) ? expiresAt : now + 60_000,
    });
    count += 1;
  }
  return count;
}

export function cachedLink(id, size, revision = '', now = Date.now()) {
  const hit = cache.get(mediaCacheKey(size, id, revision));
  if (!hit) return undefined;
  const freshUntil = hit.url ? hit.expiresAt - 60_000 : hit.expiresAt;
  if (freshUntil <= now) return undefined;
  return hit.url;
}

export function missingIds(ids, size, revision = '', now = Date.now()) {
  return [...new Set((ids || []).filter(Boolean))].filter((id) => cachedLink(id, size, revision, now) === undefined);
}

/** Ids Cloudinary did not return stay empty briefly so the list does not refetch them in a loop. */
export function rememberMisses(ids, items, size, revision = '', now = Date.now()) {
  const returned = new Set((items || []).map((item) => item?.id).filter(Boolean));
  let count = rememberLinks(items, size, revision, now);
  for (const id of ids || []) {
    if (!id || returned.has(id) || cachedLink(id, size, revision, now) !== undefined) continue;
    cache.set(mediaCacheKey(size, id, revision), { url: '', expiresAt: now + 60_000 });
    count += 1;
  }
  return count;
}

export function chunkIds(ids, size = 60) {
  const unique = [...new Set((ids || []).filter(Boolean))];
  const step = Math.max(1, size);
  const chunks = [];
  for (let index = 0; index < unique.length; index += step) chunks.push(unique.slice(index, index + step));
  return chunks;
}

export function nextRefreshIn(ids, size, revision = '', now = Date.now()) {
  let soonest = Infinity;
  for (const id of new Set((ids || []).filter(Boolean))) {
    const hit = cache.get(mediaCacheKey(size, id, revision));
    if (!hit) continue;
    const freshUntil = hit.url ? hit.expiresAt - 60_000 : hit.expiresAt;
    if (freshUntil <= now) continue;
    soonest = Math.min(soonest, freshUntil - now);
  }
  if (!Number.isFinite(soonest)) return null;
  return Math.max(1000, soonest);
}
