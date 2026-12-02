export function presentDocument(record, { hideCost = false } = {}) {
  if (!record) return null;
  const events = (record.events || []).map((event) => ({
    id: event.id,
    status: event.status,
    customerName: event.customerName,
    customerPhone: event.customerPhone,
    destinationProvince: event.destinationProvince,
    note: event.note || '',
    createdAt: event.createdAt,
    ...(hideCost ? {} : { cost: Number(event.cost) }),
  }));
  const { events: _events, cost, ...rest } = record;
  return {
    ...rest,
    ...(hideCost ? {} : { cost: Number(cost) }),
    events,
  };
}

export function splitDocuments(rows) {
  return {
    withdrawing: rows.filter((row) => row.status === 'WITHDRAWING'),
    completed: rows.filter((row) => row.status === 'COMPLETED'),
  };
}
