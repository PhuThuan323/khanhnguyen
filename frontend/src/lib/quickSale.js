export function actualSaleFloor(car) {
  const list = salePriceOf(car);
  const purchase = Math.max(0, Math.round(Number(car?.purchasePrice || 0)));
  if (list <= 0) return 0;
  if (purchase > 0 && purchase < list) return purchase;
  return Math.round(list / 2);
}

export function salePriceOf(car) {
  const raw = car?.effectivePrice != null
    ? Number(car.effectivePrice)
    : Number(car?.salePrice || 0) - Number(car?.discount || 0);
  const price = Math.round(raw);
  return Number.isSafeInteger(price) && price > 0 ? price : 0;
}

export function collectibleAmount(car, leadId) {
  const active = (car?.deposits || []).find((offer) => offer.leadId === leadId && offer.status === 'ACTIVE');
  if (active) {
    const paid = (active.payments || []).reduce((sum, payment) => sum + Number(payment.amount), 0);
    return Math.max(0, Math.round(Number(active.agreedPrice)) - paid);
  }
  if (car?.deal && !car.deal.soldAt && car.status === 'DEPOSITED') {
    const paid = (car.deal.payments || []).reduce((sum, payment) => sum + Number(payment.amount), 0);
    return Math.max(0, Math.round(Number(car.deal.agreedPrice)) - paid);
  }
  return salePriceOf(car);
}

export function validateQuickSale({ mode, amount, price }) {
  if (!Number.isSafeInteger(price) || price <= 0) return 'Xe chưa có giá bán hợp lệ.';
  if (mode === 'sell') return '';
  const value = Number(amount);
  if (!Number.isSafeInteger(value) || value <= 0) return 'Nhập số tiền cọc là số nguyên VNĐ lớn hơn 0.';
  if (value >= price) return 'Tiền cọc phải nhỏ hơn giá bán. Khách trả đủ thì chọn Bán luôn.';
  return '';
}

export async function ensureLead(api, carId, { leadId, name, phone }) {
  if (leadId) return leadId;
  const customer = String(name || '').trim();
  const mobile = String(phone || '').trim();
  if (!customer || !mobile) throw new Error('Chọn khách có sẵn hoặc nhập tên và số điện thoại.');
  const created = await api(`/cars/${carId}/leads`, { method: 'POST', body: { name: customer, phone: mobile } });
  return created.id;
}

export async function submitQuickSale(api, { car, leadId, mode, amount, note, warrantyMonths, actualPrice }) {
  const price = mode === 'sell' && actualPrice !== undefined ? Number(actualPrice) : salePriceOf(car);
  const problem = validateQuickSale({ mode, amount: mode === 'sell' ? price : Number(amount), price });
  if (problem) throw new Error(problem);
  if (price > 999_999_999_999) throw new Error('Giá bán vượt giới hạn VNĐ.');
  const months = Number(warrantyMonths);
  if (!Number.isInteger(months) || months < 0 || months > 120) throw new Error('Thời hạn bảo hành không hợp lệ.');
  if (!leadId) throw new Error('Hãy chọn khách mua.');
  const active = (car.deposits || []).find((offer) => offer.leadId === leadId && offer.status === 'ACTIVE');
  if (mode === 'sell') {
    if (actualPrice !== undefined && (active || car.deal)) throw new Error('Khách đã có giá giao dịch theo cọc; không thể đổi giá bán thực tế khi thu nốt.');
    if (actualPrice !== undefined && !(active || car.deal) && price < actualSaleFloor(car)) throw new Error(`Giá bán thực tế không được thấp hơn ${actualSaleFloor(car).toLocaleString('vi-VN')}đ.`);
    if (active) {
      const due = collectibleAmount(car, leadId);
      if (due <= 0) throw new Error('Khách này đã thanh toán đủ.');
      const result = await api(`/deposits/${active.id}/payments`, { method: 'POST', body: { amount: due, note, warrantyMonths: months } });
      return { sold: Boolean(result?.sold), message: result?.sold ? 'Đã nhận đủ tiền và bán xe.' : 'Đã ghi nhận thanh toán.' };
    }
    if (car.deal && !car.deal.soldAt && car.status === 'DEPOSITED') {
      if (car.deal.buyerLeadId && car.deal.buyerLeadId !== leadId) throw new Error('Hồ sơ cọc cũ đang gắn với khách khác.');
      const due = collectibleAmount(car, leadId);
      if (due > 0) await api(`/sales/cars/${car.id}/payments`, { method: 'POST', body: { amount: due, note } });
      await api(`/sales/cars/${car.id}/sold`, { method: 'POST', body: { warrantyMonths: months } });
      return { sold: true, message: 'Đã nhận đủ tiền và bán xe.' };
    }
    if (car.deal) throw new Error('Xe đã có hồ sơ giao dịch. Hãy mở Kinh doanh để xử lý.');
    const result = await api(`/deposits/cars/${car.id}`, { method: 'POST', body: { leadId, amount: price, note, warrantyMonths: months, ...(actualPrice !== undefined ? { actualPrice: price } : {}) } });
    return { sold: Boolean(result?.sold), message: result?.sold ? 'Đã nhận đủ tiền và bán xe.' : 'Đã ghi nhận khoản tiền.' };
  }
  if (active) throw new Error('Khách này đã có hồ sơ cọc. Hãy thu thêm trong mục Kinh doanh.');
  if (car.deal) throw new Error('Xe đã có hồ sơ cọc phiên bản cũ. Hãy xử lý trong Kinh doanh.');
  await api(`/deposits/cars/${car.id}`, { method: 'POST', body: { leadId, amount: Number(amount), note, warrantyMonths: months } });
  return { sold: false, message: 'Đã ghi cọc cho khách. Xe vẫn có thể nhận cọc từ khách khác.' };
}
