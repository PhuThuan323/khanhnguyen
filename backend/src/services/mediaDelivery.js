const ID = /^[A-Za-z0-9_-]{8,40}$/;
export const MEDIA_LINK_TTL_SECONDS = 20 * 60;

export function mediaVariant(value) {
  return value === 'view' || value === 'file' ? value : 'thumb';
}

export function parseMediaIds(value, limit = 80) {
  const raw = Array.isArray(value) ? value.join(',') : String(value || '');
  const ids = [];
  const seen = new Set();
  const cap = Math.max(0, Number(limit) || 0);
  for (const part of raw.split(',')) {
    if (ids.length >= cap) break;
    const id = part.trim();
    if (!ID.test(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

/** Signed Cloudinary delivery options. Images are resized; PDF and raw files are not. */
export function deliveryOptions({ resourceType = 'image', format, variant = 'thumb', now = Date.now(), ttlSeconds = MEDIA_LINK_TTL_SECONDS } = {}) {
  const expiresAt = Math.floor(now / 1000) + ttlSeconds;
  const image = resourceType !== 'raw' && format !== 'pdf' && variant !== 'file';
  const transformation = !image ? undefined : variant === 'view'
    ? [{ width: 1600, crop: 'limit', quality: 'auto', fetch_format: 'auto' }]
    : [{ width: 240, height: 168, crop: 'fill', gravity: 'auto', quality: 'auto', fetch_format: 'auto' }];
  return {
    secure: true,
    resource_type: resourceType || 'image',
    type: 'authenticated',
    sign_url: true,
    expires_at: expiresAt,
    ...(transformation ? { transformation } : { format: resourceType === 'raw' ? undefined : (format || undefined) }),
  };
}
