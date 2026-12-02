import test from 'node:test';
import assert from 'node:assert/strict';
import { presentDocument, splitDocuments } from '../src/services/documentHistory.js';

test('document history keeps both statuses and hides cost from non-admin', () => {
  const record = presentDocument({
    id: 'doc-1',
    carId: 'car-1',
    status: 'COMPLETED',
    customerName: 'Lan',
    customerPhone: '0901',
    destinationProvince: 'Đồng Tháp',
    cost: '1500000',
    note: 'xong',
    events: [
      { id: 'e2', status: 'COMPLETED', customerName: 'Lan', customerPhone: '0901', destinationProvince: 'Đồng Tháp', cost: '1500000', note: 'xong', createdAt: '2026-11-02' },
      { id: 'e1', status: 'WITHDRAWING', customerName: 'Lan', customerPhone: '0901', destinationProvince: 'Đồng Tháp', cost: '500000', note: 'mới rút', createdAt: '2026-11-01' },
    ],
  }, { hideCost: true });
  assert.equal(record.cost, undefined);
  assert.equal(record.events[0].cost, undefined);
  assert.equal(record.events[1].status, 'WITHDRAWING');
  assert.equal(record.events.length, 2);
});

test('a dossier list row does not need its history events', () => {
  const row = presentDocument({ id: 'd', status: 'WITHDRAWING', cost: '10', customerName: 'An' }, { hideCost: true });
  assert.deepEqual(row.events, []);
  assert.equal(row.cost, undefined);
  assert.equal(row.customerName, 'An');
});

test('dossiers split into withdrawing and completed', () => {
  const split = splitDocuments([
    { id: 'a', status: 'WITHDRAWING' },
    { id: 'b', status: 'COMPLETED' },
    { id: 'c', status: 'COMPLETED' },
  ]);
  assert.deepEqual(split.withdrawing.map((row) => row.id), ['a']);
  assert.deepEqual(split.completed.map((row) => row.id), ['b', 'c']);
});
