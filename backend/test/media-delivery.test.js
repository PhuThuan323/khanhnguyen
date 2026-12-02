import test from 'node:test';
import assert from 'node:assert/strict';
import { deliveryOptions, mediaVariant, parseMediaIds } from '../src/services/mediaDelivery.js';

test('thumbnail links are signed, short-lived and resized', () => {
  const now = 1_700_000_000_000;
  const thumb = deliveryOptions({ format: 'jpg', variant: 'thumb', now });
  assert.equal(thumb.type, 'authenticated');
  assert.equal(thumb.sign_url, true);
  assert.equal(thumb.secure, true);
  assert.equal(thumb.expires_at, Math.floor(now / 1000) + 20 * 60);
  assert.equal(thumb.transformation[0].width, 240);
  assert.equal(thumb.transformation[0].crop, 'fill');
  assert.equal(thumb.format, undefined);
});

test('a full preview is smaller than the original and a PDF is not transformed', () => {
  const view = deliveryOptions({ format: 'jpg', variant: 'view', now: 1_700_000_000_000 });
  assert.equal(view.transformation[0].width, 1600);
  assert.equal(view.transformation[0].crop, 'limit');
  const pdf = deliveryOptions({ format: 'pdf', resourceType: 'image', variant: 'view', now: 1_700_000_000_000 });
  assert.equal(pdf.transformation, undefined);
  assert.equal(pdf.format, 'pdf');
  const raw = deliveryOptions({ format: 'pdf', resourceType: 'raw', variant: 'file', now: 1_700_000_000_000 });
  assert.equal(raw.format, undefined);
  assert.equal(raw.resource_type, 'raw');
});

test('photo id lists drop junk, duplicates and anything past the cap', () => {
  assert.deepEqual(parseMediaIds('clphoto01,clphoto01, bad, !!!, clphoto02'), ['clphoto01', 'clphoto02']);
  assert.deepEqual(parseMediaIds('clphoto01,clphoto02,clphoto03', 2), ['clphoto01', 'clphoto02']);
  assert.deepEqual(parseMediaIds(''), []);
  assert.equal(mediaVariant('view'), 'view');
  assert.equal(mediaVariant('nope'), 'thumb');
});
