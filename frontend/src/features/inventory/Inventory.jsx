import { useEffect, useMemo, useState } from 'react';
import Modal from '../../components/Modal';
import Icon from '../../components/Icon';
import VndInput from '../../components/VndInput';
import Fireworks from '../../components/Fireworks';
import { money, statusText, vnDate } from '../../lib/storage';
import { api } from '../../lib/api';
import { useHydratedCar } from '../../lib/useHydratedCar';
import { exportTablePdf } from '../../lib/exportPdf';
import { usePhotoLinks } from '../../components/SecureMedia';
import { actualSaleFloor, collectibleAmount, ensureLead, salePriceOf, submitQuickSale } from '../../lib/quickSale';

function Cover({ src }) {
  return src
    ? <img src={src} alt="Ảnh xe" style={{ width: 76, height: 54, objectFit: 'cover', borderRadius: 7 }} loading="lazy" decoding="async" />
    : <span className="vehicle-no-photo" aria-label="Chưa có ảnh xe"><Icon name="car" size={26} /></span>;
}
const sum = (arr) => arr.reduce((total, item) => total + Number(item.amount || 0), 0);
const warrantyDays = (car) => (car.warrantyUntil ? Math.max(0, Math.ceil((new Date(car.warrantyUntil) - Date.now()) / 86400000)) : 0);
const canTrade = (car) => ['FOR_SALE', 'CUSTOMER_CLOSED', 'DEPOSITED'].includes(car.status);

export default function Inventory({ cars, onRefresh, user }) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [price, setPrice] = useState('');
  const [discount, setDiscount] = useState('');
  const [edit, setEdit] = useState(false);
  const [err, setErr] = useState('');
  const [tradeId, setTradeId] = useState(null);
  const [tradeMode, setTradeMode] = useState('sell');
  const [tradeLead, setTradeLead] = useState(null);
  const [tradeName, setTradeName] = useState('');
  const [tradePhone, setTradePhone] = useState('');
  const [tradeAmount, setTradeAmount] = useState('');
  const [tradeActualPrice, setTradeActualPrice] = useState('');
  const [tradeNote, setTradeNote] = useState('');
  const [tradeMonths, setTradeMonths] = useState(3);
  const [tradeErr, setTradeErr] = useState('');
  const [tradeBusy, setTradeBusy] = useState(false);
  const [celebrate, setCelebrate] = useState(null);
  const [dateEdit, setDateEdit] = useState(false);
  const [soldDate, setSoldDate] = useState('');
  const [dateBusy, setDateBusy] = useState(false);
  const selected = useHydratedCar(cars, selectedId);
  const trading = useHydratedCar(cars, tradeId);
  const visible = useMemo(() => cars.filter((car) => `${car.plate} ${car.brand} ${car.model} ${car.profileCode || ''} ${car.deal?.buyer?.name || ''} ${car.deal?.buyer?.phone || ''} ${(car.leads || []).map((lead) => `${lead.name} ${lead.phone}`).join(' ')}`.toLowerCase().includes(query.toLowerCase())), [cars, query]);
  const coverIds = useMemo(() => cars.map((car) => car.coverPhotoId).filter(Boolean), [cars]);
  const coverRevision = useMemo(() => cars.map((car) => `${car.id}:${car.coverPhotoId || ''}:${car.updatedAt || ''}`).join('|'), [cars]);
  const covers = usePhotoLinks(coverIds, 'thumb', coverRevision);
  const current = visible.filter((car) => ['READY_FOR_REVIEW', 'FOR_SALE', 'CUSTOMER_CLOSED', 'DEPOSITED'].includes(car.status));
  const sold = visible.filter((car) => car.status === 'SOLD');
  const cost = (car) => Number(car.purchasePrice || 0) + sum(car.maintenance || []) + sum(car.warranty || []) + sum(car.commissions || []) + Number(car.vehicleDocument?.cost || 0);
  const due = trading && !trading.summary ? collectibleAmount(trading, tradeLead) : 0;
  const lockedTradePrice = trading && ((trading.deposits || []).some(o => o.leadId === tradeLead && o.status === 'ACTIVE') || Boolean(trading.deal));
  const editableTradePrice = tradeMode === 'sell' && !lockedTradePrice;

  useEffect(() => {
    if (!tradeId || !trading || trading.summary || tradeLead !== null) return;
    setTradeLead(trading.leads?.[0]?.id || '');
  }, [tradeId, trading, tradeLead]);

  function open(car, modify = false) {
    setSelectedId(car.id);
    setPrice(String(car.salePrice || ''));
    setDiscount(String(car.discount || 0));
    setEdit(modify);
    setErr('');
    setDateEdit(false);
  }
  function openTrade(car, mode) {
    setTradeId(car.id);
    setTradeMode(mode);
    setTradeLead(null);
    setTradeName('');
    setTradePhone('');
    setTradeAmount('');
    setTradeActualPrice(String(salePriceOf(car)));
    setTradeNote('');
    setTradeMonths(3);
    setTradeErr('');
  }
  async function save() {
    const nextPrice = Number(price);
    const nextDiscount = Number(discount);
    if (!Number.isSafeInteger(nextPrice) || nextPrice <= 0 || !Number.isSafeInteger(nextDiscount) || nextDiscount < 0 || nextDiscount > nextPrice) return setErr('Giá dự kiến và giá bớt phải hợp lệ (VNĐ), giá bớt không vượt giá dự kiến.');
    try {
      if (selected.status === 'READY_FOR_REVIEW') {
        await api(`/cars/${selected.id}`, { method: 'PATCH', body: { status: 'FOR_SALE', salePrice: nextPrice } });
        await api(`/cars/${selected.id}/details`, { method: 'PUT', body: { discount: nextDiscount } });
      } else await api(`/cars/${selected.id}/details`, { method: 'PUT', body: { salePrice: nextPrice, discount: nextDiscount } });
      await onRefresh();
      setSelectedId(null);
    } catch (e) { setErr(e.message); }
  }
  async function submitTrade() {
    if (!trading || trading.summary) return setTradeErr('Đang tải hồ sơ xe, thử lại sau một chút.');
    if (editableTradePrice && (!Number.isSafeInteger(Number(tradeActualPrice)) || Number(tradeActualPrice) < actualSaleFloor(trading) || Number(tradeActualPrice) > 999_999_999_999)) return setTradeErr(`Giá bán thực tế không được thấp hơn ${money(actualSaleFloor(trading))}.`);
    setTradeBusy(true);
    setTradeErr('');
    try {
      const leadId = await ensureLead(api, trading.id, { leadId: tradeLead || '', name: tradeName, phone: tradePhone });
      const result = await submitQuickSale(api, { car: trading, leadId, mode: tradeMode, amount: Number(tradeAmount), note: tradeNote, warrantyMonths: Number(tradeMonths), ...(editableTradePrice ? { actualPrice: Number(tradeActualPrice) } : {}) });
      await onRefresh();
      setTradeId(null);
      if (result.sold) setCelebrate(trading);
    } catch (e) { setTradeErr(e.message); } finally { setTradeBusy(false); }
  }
  async function saveSoldDate() {
    setErr('');
    setDateBusy(true);
    try {
      await api(`/sales/cars/${selected.id}/sold-date`, { method: 'PATCH', body: { soldDate } });
      await onRefresh();
      setDateEdit(false);
    } catch (e) { setErr(e.message); } finally { setDateBusy(false); }
  }
  async function exportCar(car) {
    try {
      const report = await api(`/reports/cars/${car.id}`);
      const rows = [
        ['Giá thu mua', report.purchase], ['Chi phí bảo dưỡng', report.maintenance], ['Chi phí hồ sơ xe', report.documentCost], ['Chi phí bảo hành / hậu mãi', report.warranty], ['Hoa hồng bán xe', report.commission], ['Thu nhập giữ cọc', report.forfeited], ['Chi phí trả/đền cọc (dòng tiền)', report.refunds], ['Doanh thu bán xe', report.revenue], ['Lãi/lỗ tạm tính', report.profit],
      ].map(([item, amount]) => ({ item, amount: money(amount) }));
      exportTablePdf({
        title: 'BÁO CÁO TÀI CHÍNH THEO XE',
        subtitle: `Xe: ${car.brand} ${car.model} · Biển số: ${car.plate} · Mã: ${car.profileCode} · Khách mua: ${car.deal?.buyer?.name || '—'} · Ngày bán: ${car.deal?.soldAt ? new Date(car.deal.soldAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—'}`,
        columns: [{ key: 'item', label: 'KHOẢN MỤC', weight: 2 }, { key: 'amount', label: 'GIÁ TRỊ (VNĐ)', weight: 1 }],
        rows,
        summary: [{ label: 'TỔNG DOANH THU', value: money(report.revenue) }, { label: 'CHI PHÍ GHI NHẬN', value: money(report.cost) }, { label: 'LÃI / LỖ TẠM TÍNH', value: money(report.profit) }],
        filename: `tai-chinh-xe-${car.plate.replace(/[^a-zA-Z0-9]/g, '')}.pdf`,
      });
    } catch (e) { setErr(e.message); }
  }
  function table(items, isSold) {
    return (
      <div className="panel">
        <div className="table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>XE / HỒ SƠ</th><th>GIÁ VỐN</th><th>{isSold ? 'GIÁ ĐÃ BÁN' : 'GIÁ DỰ KIẾN'}</th><th>{isSold ? 'LỜI THỰC TẾ TẠM TÍNH' : 'LỜI DỰ KIẾN'}</th><th>TRẠNG THÁI</th><th>THAO TÁC</th>
              </tr>
            </thead>
            <tbody>
              {items.map((car) => {
                const net = Math.max(0, Number(car.salePrice || 0) - Number(car.discount || 0));
                const revenue = Number(car.deal?.agreedPrice || 0);
                return (
                  <tr key={car.id}>
                    <td><div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Cover src={covers[car.coverPhotoId]} /><div><b>{car.brand} {car.model} · {car.plate}</b><small>{car.profileCode}</small></div></div></td>
                    <td>{money(cost(car))}</td>
                    <td>{money(isSold ? revenue : net)}</td>
                    <td><b>{money((isSold ? revenue : net) - cost(car))}</b></td>
                    <td>{statusText[car.status]}</td>
                    <td>
                      <div className="row-actions">
                        <button className="btn btn-outline btn-sm" type="button" onClick={() => open(car)}>Xem lịch sử</button>
                        {!isSold && user.role === 'ADMIN' && canTrade(car) && <button className="btn btn-primary btn-sm" type="button" onClick={() => openTrade(car, 'sell')}>Bán luôn</button>}
                        {!isSold && user.role === 'ADMIN' && canTrade(car) && <button className="btn btn-outline btn-sm" type="button" onClick={() => openTrade(car, 'deposit')}>Nhận cọc</button>}
                        {!isSold && user.role === 'ADMIN' && ['FOR_SALE', 'CUSTOMER_CLOSED', 'READY_FOR_REVIEW'].includes(car.status) && <button className="btn btn-outline btn-sm" type="button" onClick={() => open(car, true)}>Điều chỉnh giá</button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {items.length === 0 && <div className="empty">Không có xe phù hợp.</div>}
        </div>
      </div>
    );
  }

  return (
    <div className="page-content">
      <div className="page-toolbar">
        <div>
          <div className="eyebrow">INVENTORY · YC02</div>
          <h2>Kho xe & định giá</h2>
          <p>Xe đã bán khóa chỉnh sửa giá. Xe đang giao dịch có thể nhận cọc hoặc bán luôn khi khách trả đủ tiền.</p>
        </div>
      </div>
      <div className="panel doc-filter"><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tra cứu biển số, tên xe, mã hồ sơ, khách mua hoặc điện thoại" style={{ width: '100%' }} /></div>
      <h3>Xe có thể bán / đang giao dịch ({current.length})</h3>
      {table(current, false)}
      <h3>Xe đã bán ({sold.length})</h3>
      {table(sold, true)}
      {selected && (
        <Modal wide title={`${selected.brand} ${selected.model} · ${selected.plate}`} subtitle={selected.profileCode} onClose={() => setSelectedId(null)}>
          {err && <div className="error-text">{err}</div>}
          {edit ? (
            <>
              <div className="field"><label>Giá dự kiến (VNĐ)</label><VndInput value={price} onChange={setPrice} /></div>
              <div className="field"><label>Giá bớt / giảm cho khách (VNĐ)</label><VndInput value={discount} onChange={setDiscount} /></div>
              <div className="stats-strip"><div><b>{money(Number(price || 0) - Number(discount || 0))}</b><span>Giá bán sau giảm</span></div><div><b>{money(Number(price || 0) - Number(discount || 0) - cost(selected))}</b><span>Lời dự kiến</span></div></div>
              <button className="btn btn-primary" type="button" onClick={save}>Lưu định giá</button>
            </>
          ) : (
            <>
              <div className="stats-strip"><div><b>{money(selected.purchasePrice)}</b><span>Giá mua</span></div><div><b>{money(sum(selected.maintenance || []))}</b><span>Bảo dưỡng</span></div><div><b>{money(sum(selected.warranty || []))}</b><span>Hậu mãi</span></div></div>
              <h4>Lịch sử khách mua</h4>
              <p>{selected.deal?.buyer ? `${selected.deal.buyer.name} · ${selected.deal.buyer.phone} · Bán ngày ${new Date(selected.deal.soldAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}` : 'Xe chưa hoàn tất bán'}</p>
              {selected.status === 'SOLD' && selected.deal?.soldAt && user.role === 'ADMIN' && (
                dateEdit ? <div className="field">
                  <label htmlFor="inventory-sold-date">Ngày bán thực tế</label>
                  <input id="inventory-sold-date" type="date" value={soldDate} onChange={e => setSoldDate(e.target.value)} />
                  <small>Ngày mới chuyển doanh thu và các khoản thu cùng ngày sang kỳ đó. Tiền cọc đã thu trước và giá vốn đã ghi nhận không đổi. Hạn bảo hành tính lại theo ngày mới.</small>
                  <div className="row-actions">
                    <button className="btn btn-primary btn-sm" type="button" disabled={dateBusy || !soldDate} onClick={saveSoldDate}>{dateBusy ? 'Đang lưu...' : 'Lưu ngày bán'}</button>
                    <button className="btn btn-outline btn-sm" type="button" disabled={dateBusy} onClick={() => setDateEdit(false)}>Hủy</button>
                  </div>
                </div> : <button className="btn btn-outline btn-sm" type="button" onClick={() => { setSoldDate(vnDate(selected.deal.soldAt)); setDateEdit(true); setErr(''); }}>Chỉnh sửa ngày bán</button>
              )}
              <h4>Bảo hành</h4>
              <p>{selected.warrantyMonths || 0} tháng · {warrantyDays(selected) > 0 ? `Còn ${warrantyDays(selected)} ngày` : 'Không còn hiệu lực'}</p>
              <h4>Chi phí bảo dưỡng</h4>
              <div className="doc-history">
                {(selected.maintenance || []).map((item) => <p key={item.id}>{new Date(item.performedAt || item.date).toLocaleDateString('vi-VN')} · {item.category || item.task} · {item.performedBy || '—'} · {money(item.amount)} · {item.note || ''}</p>)}
                {!selected.maintenance?.length && <p>Chưa ghi chi phí bảo dưỡng.</p>}
              </div>
              <h4>Hoa hồng bán xe</h4>
              {selected.commissions?.map((item) => <p key={item.id}>{item.recipient} · {money(item.amount)}</p>)}
              <h4>Chi phí bảo hành / hậu mãi</h4>
              {selected.warranty?.map((item) => <p key={item.id}>{item.date} · {item.description} · {money(item.amount)}</p>)}
              <h4>Hồ sơ rút giấy tờ</h4>
              <p>{selected.vehicleDocument ? `${selected.vehicleDocument.status === 'COMPLETED' ? 'Hoàn thành' : 'Đang rút'} · Khách: ${selected.vehicleDocument.customerName} · ${selected.vehicleDocument.destinationProvince} · ${money(selected.vehicleDocument.cost)}` : 'Chưa tạo hồ sơ rút giấy tờ'}</p>
              <h4>Lịch sử cọc</h4>
              {selected.deposits?.map((item) => <p key={item.id}>{item.lead?.name} · {money(sum(item.payments))} · {item.status}</p>)}
              <div className="notice">Ảnh đại diện có thể chọn từ ảnh kiểm định trong hồ sơ xe.</div>
            </>
          )}
          <div className="modal-actions">
            {selected.status === 'SOLD' && <button className="btn btn-primary" type="button" onClick={() => exportCar(selected)}>↓ Xuất báo cáo tài chính xe (PDF)</button>}
            <button className="btn btn-outline" type="button" onClick={() => setSelectedId(null)}>Đóng</button>
          </div>
        </Modal>
      )}
      {trading && (
        <Modal title={tradeMode === 'sell' ? 'Bán luôn · nhận đủ tiền' : 'Nhận cọc'} subtitle={`${trading.brand} ${trading.model} · ${trading.plate}`} onClose={() => setTradeId(null)}>
          {tradeErr && <div className="error-text">{tradeErr}</div>}
          {trading.summary ? <div className="notice">Đang tải hồ sơ xe…</div> : (
            <>
              <div className="notice">{tradeMode === 'sell' ? <>Khách trả đủ <b>{money(editableTradePrice ? Number(tradeActualPrice) : due)}</b>. {lockedTradePrice ? 'Giá theo cọc đã thỏa thuận, chỉ thu số tiền còn lại.' : 'Giá thực tế sẽ được lưu vào giao dịch, không đổi giá dự kiến.'}</> : <>Ghi cọc một phần, nhỏ hơn giá bán <b>{money(salePriceOf(trading))}</b>. Khách trả đủ thì dùng Bán luôn.</>}</div>
              <div className="field">
                <label>Khách mua</label>
                <select value={tradeLead || ''} onChange={(e) => setTradeLead(e.target.value)}>
                  <option value="">Khách mới</option>
                  {(trading.leads || []).map((lead) => <option key={lead.id} value={lead.id}>{lead.name} · {lead.phone}</option>)}
                </select>
              </div>
              {!tradeLead && (
                <div className="form-grid">
                  <div className="field"><label>Tên khách</label><input value={tradeName} onChange={(e) => setTradeName(e.target.value)} /></div>
                  <div className="field"><label>Số điện thoại</label><input value={tradePhone} onChange={(e) => setTradePhone(e.target.value)} /></div>
                </div>
              )}
              {editableTradePrice && <div className="field"><label>Giá bán thực tế (VNĐ) · nhận đủ tiền</label><VndInput value={tradeActualPrice} onChange={setTradeActualPrice} /><small>Giá sàn {money(actualSaleFloor(trading))}: được giảm sâu hơn giá niêm yết, không thấp hơn giá thu mua. Chưa có giá thu mua thì sàn là một nửa giá niêm yết.</small></div>}
              {tradeMode === 'deposit' && <div className="field"><label>Số tiền cọc (VNĐ)</label><VndInput value={tradeAmount} onChange={setTradeAmount} /></div>}
              <div className="field">
                <label>Thời hạn bảo hành nếu thanh toán đủ</label>
                <select value={tradeMonths} onChange={(e) => setTradeMonths(Number(e.target.value))}>{[0, 3, 4, 6, 8, 12].map((months) => <option key={months} value={months}>{months ? `${months} tháng` : 'Không bảo hành'}</option>)}</select>
              </div>
              <div className="field"><label>Ghi chú</label><textarea value={tradeNote} onChange={(e) => setTradeNote(e.target.value)} /></div>
              <div className="modal-actions">
                <button className="btn btn-outline" type="button" onClick={() => setTradeId(null)}>Hủy</button>
                <button className="btn btn-primary" type="button" disabled={tradeBusy} onClick={submitTrade}>{tradeBusy ? 'Đang lưu...' : tradeMode === 'sell' ? 'Xác nhận bán luôn' : 'Xác nhận cọc'}</button>
              </div>
            </>
          )}
        </Modal>
      )}
      {celebrate && <Fireworks title="Đã bán được xe" subtitle={`${celebrate.brand} ${celebrate.model} · ${celebrate.plate}`} onDone={() => setCelebrate(null)} />}
    </div>
  );
}
