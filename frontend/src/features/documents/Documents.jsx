import { useEffect, useMemo, useState } from 'react';
import { api } from '../../lib/api';
import VndInput from '../../components/VndInput';
import { money } from '../../lib/storage';
import VehicleLookup from '../../components/VehicleLookup';

const PROVINCES = ['An Giang','Bắc Ninh','Cà Mau','Cao Bằng','Cần Thơ','Đà Nẵng','Đắk Lắk','Điện Biên','Đồng Nai','Đồng Tháp','Gia Lai','Hà Nội','Hà Tĩnh','Hải Phòng','Hồ Chí Minh','Huế','Hưng Yên','Khánh Hòa','Lai Châu','Lâm Đồng','Lạng Sơn','Lào Cai','Nghệ An','Ninh Bình','Phú Thọ','Quảng Ngãi','Quảng Ninh','Quảng Trị','Sơn La','Tây Ninh','Thái Nguyên','Thanh Hóa','Tuyên Quang','Vĩnh Long'];
const STATUS = { WITHDRAWING: 'Đang rút', COMPLETED: 'Đã hoàn thành' };
const empty = { status: 'WITHDRAWING', customerName: '', customerPhone: '', destinationProvince: 'Đồng Tháp', cost: '', note: '' };

function matches(row, term) {
  return `${row.car?.plate || ''} ${row.car?.brand || ''} ${row.car?.model || ''} ${row.customerName || ''} ${row.destinationProvince || ''}`.toLowerCase().includes(term);
}

export default function Documents({ user, onRefresh, reloadToken }) {
  const [carId, setCarId] = useState('');
  const [form, setForm] = useState(empty);
  const [record, setRecord] = useState(null);
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const admin = user.role === 'ADMIN';
  const term = filter.trim().toLowerCase();
  const shown = useMemo(() => rows.filter((row) => matches(row, term)), [rows, term]);
  const withdrawing = shown.filter((row) => row.status === 'WITHDRAWING');
  const completed = shown.filter((row) => row.status === 'COMPLETED');
  const history = record?.events?.length ? record.events : (record ? [record] : []);

  useEffect(() => {
    let active = true;
    api('/documents').then((list) => { if (active) setRows(Array.isArray(list) ? list : []); }).catch((e) => active && setError(e.message));
    return () => { active = false; };
  }, [reloadToken]);

  useEffect(() => {
    if (!carId) { setRecord(null); setForm(empty); return undefined; }
    let active = true;
    setBusy(true);
    api(`/documents/cars/${carId}`).then((next) => {
      if (!active) return;
      setRecord(next);
      setForm(next ? { status: next.status, customerName: next.customerName, customerPhone: next.customerPhone, destinationProvince: next.destinationProvince, cost: next.cost == null ? '' : String(next.cost), note: next.note || '' } : empty);
    }).catch((e) => active && setError(e.message)).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [carId, reloadToken]);

  async function save() {
    if (!carId || !form.customerName.trim() || !form.customerPhone.trim() || !form.destinationProvince) return setError('Hãy chọn xe, tên khách, số điện thoại và tỉnh/thành.');
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const out = await api(`/documents/cars/${carId}`, { method: 'PUT', body: { ...form, cost: Number(form.cost || 0) } });
      setRecord(out);
      setSuccess('Đã lưu hồ sơ và thêm một mốc vào lịch sử.');
      await onRefresh(['cars']);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  async function remove() {
    if (!record || !window.confirm('Xóa hồ sơ rút giấy tờ của xe này? Chi phí hồ sơ sẽ không còn trong báo cáo.')) return;
    setBusy(true);
    try {
      await api(`/documents/cars/${carId}`, { method: 'DELETE' });
      setRecord(null);
      setForm(empty);
      setSuccess('Đã xóa hồ sơ xe.');
      await onRefresh(['cars']);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  function column(title, items, hint) {
    return (
      <section className="panel doc-column">
        <div className="panel-head">
          <div>
            <h3>{title}</h3>
            <p>{items.length} hồ sơ · {hint}</p>
          </div>
        </div>
        <div className="doc-list">
          {items.map((row) => (
            <button type="button" key={row.id} className={`doc-row ${carId === row.carId ? 'selected' : ''}`} onClick={() => { setCarId(row.carId); setError(''); setSuccess(''); }}>
              <b>{row.car?.brand} {row.car?.model} · {row.car?.plate}</b>
              <span>{row.customerName} · {row.customerPhone}</span>
              <small>{row.destinationProvince}{admin && row.cost != null ? ` · ${money(row.cost)}` : ''} · {new Date(row.updatedAt || row.createdAt).toLocaleDateString('vi-VN')}</small>
            </button>
          ))}
          {!items.length && <div className="empty empty-inline">Chưa có hồ sơ ở trạng thái này.</div>}
        </div>
      </section>
    );
  }

  return (
    <div className="page-content documents-page">
      <div className="page-toolbar">
        <div>
          <div className="eyebrow">DOCUMENT CONTROL</div>
          <h2>Hồ sơ xe · Rút giấy tờ</h2>
          <p>Lịch sử hồ sơ chia làm hai trạng thái: đang rút và đã hoàn thành. Mỗi lần lưu được giữ lại, không ghi đè mất mốc cũ.</p>
        </div>
      </div>
      {error && <div className="error-text">{error}</div>}
      {success && <div className="notice">{success}</div>}
      <div className="panel doc-filter">
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Lọc biển số, khách, tỉnh thành trong lịch sử" aria-label="Lọc lịch sử hồ sơ" />
      </div>
      <div className="doc-board">
        {column('Đang rút', withdrawing, 'giấy tờ chưa xong')}
        {column('Đã hoàn thành', completed, 'đã rút xong')}
      </div>
      <section className="panel doc-editor">
        <div className="panel-head">
          <div>
            <h3>Cập nhật hồ sơ</h3>
            <p>Chọn xe trong danh sách hoặc tra cứu biển số.</p>
          </div>
        </div>
        <div className="doc-editor-body">
          <div className="field">
            <label>Tra cứu xe</label>
            <VehicleLookup value={carId} onSelect={(id) => { setCarId(id); setError(''); setSuccess(''); }} placeholder="Nhập ít nhất 2 ký tự: biển số, dòng xe, khách mua" />
          </div>
          {busy && <div className="notice">Đang tải hoặc lưu hồ sơ…</div>}
          {carId && (
            <>
              <div className="form-grid">
                <div className="field">
                  <label>Trạng thái</label>
                  <select disabled={!admin} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="WITHDRAWING">Đang rút</option>
                    <option value="COMPLETED">Đã hoàn thành</option>
                  </select>
                </div>
                <div className="field">
                  <label>Rút về tỉnh / thành</label>
                  <select disabled={!admin} value={form.destinationProvince} onChange={(e) => setForm({ ...form, destinationProvince: e.target.value })}>
                    {PROVINCES.map((name) => <option value={name} key={name}>{name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Khách hàng</label>
                  <input disabled={!admin} value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} placeholder="Họ và tên khách" />
                </div>
                <div className="field">
                  <label>Số điện thoại khách</label>
                  <input disabled={!admin} type="tel" value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} />
                </div>
                <div className="field">
                  <label>Chi phí hồ sơ (VNĐ)</label>
                  <VndInput value={form.cost} onChange={(value) => setForm({ ...form, cost: value })} />
                  <small>Khoản này được cộng vào chi phí chiếc xe. Mỗi lần lưu tạo thêm một dòng lịch sử.</small>
                </div>
              </div>
              <div className="field">
                <label>Ghi chú</label>
                <textarea disabled={!admin} rows={3} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Giấy tờ cần bổ sung, lịch rút hồ sơ..." />
              </div>
              {admin && (
                <div className="modal-actions">
                  <button className="btn btn-primary" type="button" disabled={busy} onClick={save}>Lưu hồ sơ</button>
                  {record && <button className="btn btn-outline" type="button" disabled={busy} onClick={remove}>Xóa hồ sơ</button>}
                </div>
              )}
              <h4 className="doc-history-title">Lịch sử hồ sơ</h4>
              <div className="doc-history">
                {history.map((item) => (
                  <div className="maintenance-history-row" key={item.id || item.createdAt}>
                    <div>
                      <b>{STATUS[item.status] || item.status}</b>
                      <small>{item.createdAt ? new Date(item.createdAt).toLocaleString('vi-VN') : 'Hiện tại'} · {item.destinationProvince}</small>
                      <p>{item.customerName} · {item.customerPhone}{item.note ? ` · ${item.note}` : ''}</p>
                    </div>
                    {admin && item.cost != null && <div><b>{money(item.cost)}</b></div>}
                  </div>
                ))}
                {!history.length && <div className="empty empty-inline">Xe này chưa có hồ sơ. Lần lưu đầu tiên sẽ mở lịch sử.</div>}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
