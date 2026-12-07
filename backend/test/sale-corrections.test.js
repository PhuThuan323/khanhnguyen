import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { prisma } from '../src/db.js';
import deposits from '../src/routes/deposits.js';
import sales from '../src/routes/sales.js';
import { redactDeal } from '../src/services/salesLogic.js';
import { summarizeFinance } from '../src/services/reporting.js';

function store() {
  const car = { id: 'car-1', status: 'FOR_SALE', salePrice: 210_000_000, discount: 0, warrantyMonths: 0, warrantyUntil: null };
  const offers = [], offerPayments = [], payments = [], logs = [];
  let deal = null;
  const tx = {
    car: {
      updateMany: async ({ where, data }) => {
        const statuses = Array.isArray(where.status?.in) ? where.status.in : [where.status];
        if (where.id !== car.id || !statuses.includes(car.status)) return { count: 0 };
        Object.assign(car, data);
        return { count: 1 };
      },
      findUnique: async () => ({ ...car }),
      update: async ({ data }) => Object.assign(car, data),
    },
    salesLead: { findFirst: async ({ where }) => ({ id: where.id, carId: car.id }) },
    carDeal: {
      findUnique: async () => deal ? { ...deal } : null,
      create: async ({ data }) => (deal = { ...data, id: 'deal-1' }),
      update: async ({ data }) => Object.assign(deal, data),
    },
    carDeposit: {
      create: async ({ data }) => {
        const offer = { ...data, id: `offer-${offers.length + 1}`, status: 'ACTIVE' };
        offers.push(offer);
        return offer;
      },
      update: async ({ where, data }) => Object.assign(offers.find(o => o.id === where.id), data),
      updateMany: async () => ({ count: 0 }),
      findFirst: async ({ where }) => {
        const offer = offers.find(o => o.carId === where.carId && o.leadId === where.leadId && o.status === where.status);
        return offer ? { ...offer, payments: offerPayments.filter(p => p.depositId === offer.id) } : null;
      },
    },
    carDepositPayment: {
      create: async ({ data }) => {
        const row = { ...data, id: `dp-${offerPayments.length + 1}` };
        offerPayments.push(row);
        return row;
      },
      update: async ({ where, data }) => Object.assign(offerPayments.find(p => p.id === where.id), data),
    },
    salePayment: {
      create: async ({ data }) => {
        const row = { ...data, id: `pay-${payments.length + 1}` };
        payments.push(row);
        return row;
      },
      findMany: async ({ where }) => payments.filter(p => p.dealId === where.dealId),
      update: async ({ where, data }) => Object.assign(payments.find(p => p.id === where.id), data),
    },
    auditLog: { create: async ({ data }) => { logs.push(data); return data; } },
  };
  return { tx, car, offers, offerPayments, payments, logs, get deal() { return deal; } };
}

test('Admin sells at a lower actual price; correction updates sale day and warranty, not paid amount', async () => {
  const originalTransaction = prisma.$transaction;
  const state = store();
  let role = 'ADMIN';
  prisma.$transaction = async fn => fn(state.tx);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = { id: 'admin-1', role }; next(); });
  app.use('/deposits', deposits);
  app.use('/sales', sales);
  app.use((err, _req, res, _next) => res.status(err.name === 'ZodError' ? 400 : 500).json({ message: err.message }));
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const request = async (path, method, body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  try {
    const sold = await request('/deposits/cars/car-1', 'POST', {
      leadId: 'lead-1', amount: 175_000_000, actualPrice: 175_000_000, warrantyMonths: 12, note: 'giảm sâu',
    });
    assert.equal(sold.status, 201);
    assert.equal(sold.body.sold, true);
    assert.equal(state.car.status, 'SOLD');
    assert.equal(state.car.salePrice, 210_000_000);
    assert.equal(state.offers[0].agreedPrice, 175_000_000);
    assert.equal(state.deal.agreedPrice, 175_000_000);
    assert.equal(state.offerPayments[0].amount, 175_000_000);
    assert.equal(state.payments[0].amount, 175_000_000);
    assert.equal(redactDeal({ ...state.deal, buyer: { id: 'lead-1' }, payments: state.payments }).agreedPrice, 175_000_000);

    const originalSaleDay = state.deal.soldAt.toISOString();
    const correction = await request('/sales/cars/car-1/sold-date', 'PATCH', { soldDate: '2026-11-07' });
    assert.equal(correction.status, 200);
    assert.equal(state.deal.soldAt.toISOString(), '2026-11-07T05:00:00.000Z');
    assert.equal(state.car.warrantyUntil.toISOString(), '2027-11-07T05:00:00.000Z');
    assert.equal(state.logs.at(-1).action, 'CAR_SOLD_DATE_CORRECTED');
    assert.equal(state.deal.costCutoffAt.toISOString(), originalSaleDay);
    assert.equal(state.payments[0].receivedAt.toISOString(), '2026-11-07T05:00:00.000Z');
    assert.equal(state.offerPayments[0].createdAt.toISOString(), '2026-11-07T05:00:00.000Z');
    assert.equal(state.logs.at(-1).detail.receiptsMoved, 2);
    assert.equal(state.deal.agreedPrice, 175_000_000);
    assert.equal(state.payments[0].amount, 175_000_000);
    state.payments.push({ id: 'pay-earlier', dealId: 'deal-1', amount: 10_000_000, receivedAt: new Date('2026-10-01T05:00:00.000Z') });
    const second = await request('/sales/cars/car-1/sold-date', 'PATCH', { soldDate: '2026-11-02' });
    assert.equal(second.status, 200);
    assert.equal(state.deal.costCutoffAt.toISOString(), originalSaleDay);
    assert.equal(state.payments.at(-1).receivedAt.toISOString(), '2026-10-01T05:00:00.000Z');
    const summary = summarizeFinance({
      soldDeals: [{ ...state.deal, car: { purchasePrice: 120_000_000, maintenance: [], vehicleDocument: null } }],
      payments: state.payments, acquiredCars: [], maintenance: [], expenses: [], warranty: [],
    });
    assert.equal(summary.salesRevenue, 175_000_000);
    assert.equal(summary.estimatedProfit, 55_000_000);

    role = 'EMPLOYEE';
    assert.equal((await request('/sales/cars/car-1/sold-date', 'PATCH', { soldDate: '2026-11-07' })).status, 403);
    role = 'ADMIN';
    assert.equal((await request('/sales/cars/car-1/sold-date', 'PATCH', { soldDate: '2026-02-30' })).status, 400);
    assert.equal(state.deal.soldAt.toISOString(), '2026-11-02T05:00:00.000Z');

    const partial = store();
    prisma.$transaction = async fn => fn(partial.tx);
    const rejected = await request('/deposits/cars/car-1', 'POST', {
      leadId: 'lead-2', amount: 50_000_000, actualPrice: 175_000_000,
    });
    assert.equal(rejected.status, 409);
    const belowFloor = await request('/deposits/cars/car-1', 'POST', {
      leadId: 'lead-2', amount: 50_000_000, actualPrice: 50_000_000,
    });
    assert.equal(belowFloor.status, 409);
    assert.match(belowFloor.body.message, /không được thấp hơn/);
    assert.equal(partial.offers.length, 0);
    assert.equal(partial.car.status, 'FOR_SALE');
    const deposit = await request('/deposits/cars/car-1', 'POST', { leadId: 'lead-2', amount: 50_000_000 });
    assert.equal(deposit.status, 201);
    assert.equal(deposit.body.sold, false);
    assert.equal(partial.offers[0].agreedPrice, 210_000_000);
    assert.equal(partial.car.status, 'DEPOSITED');
    assert.equal((await request('/sales/cars/car-1/sold-date', 'PATCH', { soldDate: '2026-11-07' })).status, 409);
    role = 'EMPLOYEE';
    assert.equal((await request('/deposits/cars/car-1', 'POST', { leadId: 'lead-2', amount: 175_000_000, actualPrice: 175_000_000 })).status, 403);
  } finally {
    prisma.$transaction = originalTransaction;
    await new Promise(resolve => server.close(resolve));
    await prisma.$disconnect();
  }
});
