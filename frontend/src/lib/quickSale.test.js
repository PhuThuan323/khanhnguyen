import test from 'node:test';
import assert from 'node:assert/strict';
import { actualSaleFloor, collectibleAmount, salePriceOf, submitQuickSale, validateQuickSale, ensureLead } from './quickSale.js';

test('a deposit must stay below the full sale price', () => {
  assert.match(validateQuickSale({ mode: 'deposit', amount: 100, price: 100 }), /Bán luôn/);
  assert.equal(validateQuickSale({ mode: 'deposit', amount: 40, price: 100 }), '');
  assert.equal(validateQuickSale({ mode: 'sell', price: 100 }), '');
  assert.match(validateQuickSale({ mode: 'sell', price: 0 }), /giá bán/);
});

test('selling immediately posts the full price after discount', async () => {
  const calls = [];
  const api = async (path, options) => {
    calls.push({ path, body: options.body });
    return { sold: true };
  };
  const car = { id: 'c1', salePrice: 500_000_000, discount: 20_000_000, deposits: [], status: 'FOR_SALE' };
  const result = await submitQuickSale(api, { car, leadId: 'l1', mode: 'sell', warrantyMonths: 3, note: 'đủ tiền' });
  assert.equal(result.sold, true);
  assert.equal(salePriceOf(car), 480_000_000);
  assert.equal(calls[0].path, '/deposits/cars/c1');
  assert.equal(calls[0].body.amount, 480_000_000);
  assert.equal(calls[0].body.leadId, 'l1');
});

test('immediate sale uses the actual price for the full payment without changing the listed price', async () => {
  const calls = [];
  const api = async (path, options) => {
    calls.push({ path, body: options.body });
    return { sold: true };
  };
  const car = { id: 'c2', salePrice: 510_000_000, discount: 10_000_000, deposits: [], status: 'FOR_SALE' };
  const result = await submitQuickSale(api, { car, leadId: 'l2', mode: 'sell', actualPrice: 420_000_000, warrantyMonths: 12, note: 'giảm sâu' });
  assert.equal(result.sold, true);
  assert.equal(salePriceOf(car), 500_000_000);
  assert.deepEqual(calls[0], { path: '/deposits/cars/c2', body: { leadId: 'l2', amount: 420_000_000, actualPrice: 420_000_000, warrantyMonths: 12, note: 'giảm sâu' } });
  await assert.rejects(() => submitQuickSale(api, { car, leadId: 'l2', mode: 'sell', actualPrice: 0, warrantyMonths: 12 }), /giá bán/);
  assert.equal(actualSaleFloor(car), 250_000_000);
  await assert.rejects(() => submitQuickSale(api, { car, leadId: 'l2', mode: 'sell', actualPrice: 200_000_000, warrantyMonths: 12 }), /không được thấp hơn/);
  const priced = { ...car, purchasePrice: 300_000_000 };
  assert.equal(actualSaleFloor(priced), 300_000_000);
  await assert.rejects(() => submitQuickSale(api, { car: priced, leadId: 'l2', mode: 'sell', actualPrice: 280_000_000, warrantyMonths: 12 }), /không được thấp hơn/);
  assert.equal(calls.length, 1);
});

test('selling a car that already has a deposit collects only the remainder', async () => {
  const calls = [];
  const api = async (path, options) => {
    calls.push({ path, body: options.body });
    return { sold: true };
  };
  const car = {
    id: 'c1',
    salePrice: 500,
    discount: 0,
    status: 'DEPOSITED',
    deposits: [{ id: 'd1', leadId: 'l1', status: 'ACTIVE', agreedPrice: 500, payments: [{ amount: 120 }, { amount: 30 }] }],
  };
  await submitQuickSale(api, { car, leadId: 'l1', mode: 'sell', warrantyMonths: 6, note: 'tất toán' });
  assert.equal(collectibleAmount(car, 'l1'), 350);
  assert.equal(calls[0].path, '/deposits/d1/payments');
  assert.equal(calls[0].body.amount, 350);
  assert.equal(calls[0].body.warrantyMonths, 6);
  await assert.rejects(() => submitQuickSale(api, { car, leadId: 'l1', mode: 'sell', actualPrice: 300, warrantyMonths: 6 }), /giá giao dịch theo cọc/);
  assert.equal(calls.length, 1);
});

test('a new buyer is created before the deposit when none is selected', async () => {
  const calls = [];
  const api = async (path, options) => {
    calls.push({ path, body: options.body });
    return { id: 'lead-new', sold: false };
  };
  const leadId = await ensureLead(api, 'c9', { name: '  Minh  ', phone: ' 0912 ' });
  const car = { id: 'c9', salePrice: 200, discount: 0, deposits: [], status: 'FOR_SALE' };
  const result = await submitQuickSale(api, { car, leadId, mode: 'deposit', amount: 50, warrantyMonths: 0, note: 'cọc' });
  assert.equal(leadId, 'lead-new');
  assert.equal(result.sold, false);
  assert.equal(calls[0].body.name, 'Minh');
  assert.equal(calls[1].path, '/deposits/cars/c9');
  assert.equal(calls[1].body.amount, 50);
});
