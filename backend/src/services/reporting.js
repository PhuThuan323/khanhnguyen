const HCM_OFFSET_MS = 7 * 3600_000;
const ONE_DAY = 86_400_000;
const toDay = d => new Date(d.getTime() + HCM_OFFSET_MS).toISOString().slice(0, 10);
const dayIndex = ymd => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const date = new Date(`${ymd}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === ymd ? date : null;
};
export function todayVietnam() { return toDay(new Date()); }
export function periodWindow(period, anchor = todayVietnam(), bounds = {}) {
  if (period === 'range') {
    const from = dayIndex(bounds.from);
    const to = dayIndex(bounds.to);
    if (!from || !to) throw new Error('Khoảng ngày không hợp lệ (YYYY-MM-DD).');
    if (from.getTime() > to.getTime()) throw new Error('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
    const next = new Date(to.getTime() + ONE_DAY);
    return { start: new Date(from.getTime() - HCM_OFFSET_MS), end: new Date(next.getTime() - HCM_OFFSET_MS), startDate: bounds.from, endDateExclusive: toDay(new Date(next.getTime() - HCM_OFFSET_MS)) };
  }
  if (!['week', 'month'].includes(period)) throw new Error('Chỉ hỗ trợ báo cáo tuần, tháng hoặc khoảng ngày.');
  const day = dayIndex(anchor);
  if (!day) throw new Error('Ngày báo cáo không hợp lệ (YYYY-MM-DD).');
  let start;
  let next;
  if (period === 'week') {
    const weekday = (day.getUTCDay() + 6) % 7; // Monday = 0
    start = new Date(day.getTime() - weekday * ONE_DAY);
    next = new Date(start.getTime() + 7 * ONE_DAY);
  } else {
    start = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1));
    next = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 1));
  }
  return { start: new Date(start.getTime() - HCM_OFFSET_MS), end: new Date(next.getTime() - HCM_OFFSET_MS), startDate: toDay(new Date(start.getTime() - HCM_OFFSET_MS)), endDateExclusive: toDay(new Date(next.getTime() - HCM_OFFSET_MS)) };
}
export const sumMoney = (values) => values.reduce((sum, value) => sum + Number(value || 0), 0);
/** Cash handed to an employee is not an operating expense. Spent is the employee-assigned expense in the same window. */
export function employeeCashBalances(handovers = [], expenses = [], names = new Map()) {
  const rows = new Map();
  const touch = (id) => {
    if (!rows.has(id)) rows.set(id, { employeeId: id, name: names.get(id) || 'Nhân viên không xác định', received: 0, spent: 0 });
    return rows.get(id);
  };
  for (const handover of handovers) touch(handover.employeeId).received += Number(handover.amount || 0);
  for (const expense of expenses) {
    if (expense.payeeType !== 'EMPLOYEE' || !expense.assignedToId) continue;
    touch(expense.assignedToId).spent += Number(expense.amount || 0);
  }
  return [...rows.values()].map((row) => ({ ...row, remaining: row.received - row.spent })).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}
/** Cost basis stays at the first recorded sale instant, even if the displayed sale day is corrected later. */
export function saleCostCutoff(deal) {
  const raw = deal?.costCutoffAt || deal?.soldAt;
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}
export function costCountsTowardSale(deal, at) {
  const cutoff = saleCostCutoff(deal);
  if (!cutoff || !at) return true;
  const when = new Date(at);
  return Number.isNaN(when.getTime()) || when <= cutoff;
}
export function isPostSaleCost(deal, at) {
  const cutoff = saleCostCutoff(deal);
  if (!cutoff || !at) return false;
  const when = new Date(at);
  return !Number.isNaN(when.getTime()) && when > cutoff;
}
/** Move a receipt recorded on the original sale day onto the corrected day. Earlier deposits stay put. */
export function shiftReceiptToSaleDay(timestamp, previousSoldAt, nextSoldAt) {
  const at = new Date(timestamp);
  const previous = new Date(previousSoldAt);
  const next = new Date(nextSoldAt);
  if ([at, previous, next].some(date => Number.isNaN(date.getTime()))) return at;
  if (toDay(at) !== toDay(previous)) return at;
  return new Date(at.getTime() + (next.getTime() - previous.getTime()));
}
export function summarizeFinance({ soldDeals, payments, acquiredCars, maintenance, expenses, warranty, documents = [], legacySoldCount = 0 }) {
  const salesRevenue = sumMoney(soldDeals.map(d => d.agreedPrice));
  const soldVehicleCost = sumMoney(soldDeals.map(d => d.car.purchasePrice));
  const soldMaintenanceCost = sumMoney(soldDeals.flatMap(d => d.car.maintenance.filter(m => costCountsTowardSale(d, m.performedAt)).map(m => m.amount)));
  const soldDocumentCost = sumMoney(soldDeals.map(d => costCountsTowardSale(d, d.car.vehicleDocument?.createdAt) ? d.car.vehicleDocument?.cost : 0));
  const costOfCarsSold = soldVehicleCost + soldMaintenanceCost + soldDocumentCost;
  const purchaseCashOut = sumMoney(acquiredCars.map(c => c.purchasePrice));
  const maintenanceCashOut = sumMoney(maintenance.map(m => m.amount));
  const operatingExpenses = sumMoney(expenses.map(e => e.amount));
  const warrantyExpenses = sumMoney(warranty.map(w => w.amount));
  const documentCashOut = sumMoney(documents.map(w => w.cost));
  // Costs recorded after sale affect the period incurred, not retroactively the sale month.
  const postSaleMaintenance = sumMoney(maintenance.filter(m => isPostSaleCost(m.car?.deal, m.performedAt)).map(m => m.amount));
  const postSaleDocuments = sumMoney(documents.filter(d => isPostSaleCost(d.car?.deal, d.createdAt)).map(d => d.cost));
  const receipts = sumMoney(payments.map(p => p.amount));
  const totalCashOut = purchaseCashOut + maintenanceCashOut + operatingExpenses + warrantyExpenses + documentCashOut;
  return {
    salesRevenue, receipts, costOfCarsSold, purchaseCashOut, maintenanceCashOut,
    operatingExpenses, warrantyExpenses, documentCashOut, postSaleMaintenance, postSaleDocuments, totalCashOut,
    estimatedProfit: salesRevenue - costOfCarsSold - operatingExpenses - warrantyExpenses - postSaleMaintenance - postSaleDocuments,
    estimatedCashFlow: receipts - totalCashOut,
    soldCount: soldDeals.length,
    leadCount: null,
    legacySoldCount,
  };
}
