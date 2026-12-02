import { useRef, useState } from 'react';
import Modal from '../../components/Modal';
import CarProfileActions from '../../components/CarProfileActions';
import { api } from '../../lib/api';
import { money, vnDate } from '../../lib/storage';
import VndInput from '../../components/VndInput';

const TYPES = ['Đồng', 'Sơn', 'Sửa máy', 'Điện', 'Nội thất', 'Khác', 'Tặng'];
const empty = { category: 'Đồng', task: 'Đồng', amount: '', performedBy: '', note: '', performedAt: '' };

export default function Maintenance({ cars, onRefresh, user }) {
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(empty);
  const [selected, setSelected] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const permitted = user.role === 'ADMIN';
  const eligible = cars.filter((c) => c.status !== 'INSPECTION' && c.status !== 'CANCELLED' && `${c.plate} ${c.brand} ${c.model} ${c.profileCode || ''} ${c.deal?.buyer?.name || ''}`.toLowerCase().includes(search.toLowerCase()));
  const expandedCar = cars.find((item) => item.id === expanded);

  async function run(fn) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try { await fn(); await onRefresh(); } catch (e) { setError(e.message); } finally { lock.current = false; setBusy(false); }
  }

  const add = () => run(async () => {
    if (!form.category || form.amount === '' || Number(form.amount) < 0) throw Error('Hãy chọn công việc và nhập chi phí.');
    const { performedAt, ...rest } = form;
    await api(`/maintenance/cars/${selected.id}`, { method: 'POST', body: { ...rest, task: form.category, amount: Number(form.amount), ...(performedAt ? { performedAt: new Date(`${performedAt}T12:00:00+07:00`).toISOString() } : {}) } });
    setExpanded(selected.id);
    setSelected(null);
    setForm(empty);
  });
  const update = () => run(async () => {
    await api(`/maintenance/${editing.id}`, { method: 'PATCH', body: { category: form.category, task: form.category, amount: Number(form.amount), performedBy: form.performedBy, note: form.note, ...(form.performedAt ? { performedAt: new Date(`${form.performedAt}T12:00:00+07:00`).toISOString() } : {}) } });
    setEditing(null);
    setForm(empty);
  });
  const remove = (record) => {
    if (window.confirm(`Xóa khoản ${record.task} (${money(record.amount)})?`)) run(async () => api(`/maintenance/${record.id}`, { method: 'DELETE' }));
  };
  const total = eligible.reduce((sum, car) => sum + (car.maintenance || []).reduce((inner, item) => inner + Number(item.amount || 0), 0), 0);
  const closeForm = () => { setSelected(null); setEditing(null); setForm(empty); };

  return (
    <div className="page-content maintenance-page">
      <div className="page-toolbar">
        <div>
          <div className="eyebrow">YC01 · WORKSHOP</div>
          <h2>Phân nhóm bảo dưỡng & chi phí</h2>
          <p>Chọn nhóm công việc, người hoặc xưởng thực hiện, nhập chi phí và ghi chú. Chỉ Admin được ghi chi phí.</p>
        </div>
      </div>
      {error && <div className="error-text">{error}</div>}
      <div className="stats-strip">
        <div><b>{eligible.length}</b><span>Hồ sơ xe</span></div>
        {permitted && <div><b>{money(total)}</b><span>Chi phí bảo dưỡng đã ghi</span></div>}
      </div>
      <div className="panel doc-filter">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm biển số / hồ sơ / người mua để ghi bảo dưỡng" aria-label="Tìm xe để ghi bảo dưỡng" />
      </div>
      <div className="panel">
        <div className="table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>XE / BIỂN SỐ</th>
                <th>HẠNG MỤC</th>
                {permitted && <th>CHI PHÍ</th>}
                <th>THAO TÁC</th>
              </tr>
            </thead>
            <tbody>
              {eligible.map((car) => (
                <tr key={car.id}>
                  <td><b>{car.brand} {car.model} · {car.plate}</b><small>{car.profileCode}</small></td>
                  <td>{(car.maintenance || []).length} ghi nhận</td>
                  {permitted && <td>{money((car.maintenance || []).reduce((sum, item) => sum + Number(item.amount || 0), 0))}</td>}
                  <td>
                    <div className="row-actions">
                      <button className="btn btn-outline btn-sm" type="button" onClick={() => setExpanded(expanded === car.id ? null : car.id)}>Lịch sử bảo dưỡng</button>
                      {permitted && <button className="btn btn-primary btn-sm" type="button" disabled={busy} onClick={() => { setSelected(car); setForm(empty); }}>＋ Ghi chi phí</button>}
                      {permitted && car.status === 'MAINTENANCE' && <button className="btn btn-outline btn-sm" type="button" disabled={busy} onClick={() => run(async () => api(`/maintenance/cars/${car.id}/complete`, { method: 'PUT' }))}>{busy ? 'Đang chốt...' : 'Chốt'}</button>}
                      {permitted && <CarProfileActions car={car} busy={busy} onRefresh={onRefresh} />}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!eligible.length && <div className="empty">Không có xe phù hợp.</div>}
        </div>
      </div>
      {expandedCar && (
        <div className="panel maintenance-history">
          <div className="panel-head"><div><h3>Lịch sử xe {expandedCar.plate}</h3><p>Các khoản chi phí gắn với hồ sơ xe, có thể sửa hoặc xóa.</p></div></div>
          <div className="doc-editor-body">
            {(expandedCar.maintenance || []).map((record) => (
              <div className="maintenance-history-row" key={record.id}>
                <div>
                  <b>{record.category || record.task || 'Khác'}</b>
                  <small>{new Date(record.performedAt || record.date).toLocaleString('vi-VN')} · {record.performedBy || record.employee?.name || 'Chưa ghi'}</small>
                  <p>{record.note || 'Không ghi chú'}</p>
                </div>
                <div className="row-actions">
                  <b>{permitted ? money(record.amount) : 'Đã ghi'}</b>
                  {permitted && <button className="btn btn-outline btn-sm" type="button" disabled={busy} onClick={() => { setEditing(record); setForm({ category: record.category || 'Khác', task: record.task, amount: record.amount, performedBy: record.performedBy || '', note: record.note || '', performedAt: record.performedAt ? vnDate(record.performedAt) : '' }); }}>Sửa</button>}
                  {permitted && <button className="btn btn-outline btn-sm" type="button" disabled={busy} onClick={() => remove(record)}>Xóa</button>}
                </div>
              </div>
            ))}
            {!expandedCar.maintenance?.length && <div className="empty empty-inline">Chưa ghi chi phí bảo dưỡng cho xe này.</div>}
          </div>
        </div>
      )}
      {(selected || editing) && (
        <Modal title={editing ? 'Sửa chi phí bảo dưỡng' : 'Ghi chi phí bảo dưỡng'} subtitle={(selected || cars.find((car) => car.id === editing?.carId))?.plate || ''} onClose={closeForm}>
          <div className="field">
            <label id="maintenance-category-label">Chọn nhóm bảo dưỡng (một nhóm cho mỗi khoản chi)</label>
            <div className="maintenance-pills" role="radiogroup" aria-labelledby="maintenance-category-label">
              {TYPES.map((type) => (
                <label key={type} className={`maintenance-pill ${form.category === type ? 'active' : ''}`}>
                  <input type="radio" name="maintenanceCategory" checked={form.category === type} onChange={() => setForm({ ...form, category: type, task: type })} />
                  <span>{type}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="form-grid">
            <div className="field">
              <label>Người / xưởng thực hiện</label>
              <input disabled={busy} value={form.performedBy} onChange={(e) => setForm({ ...form, performedBy: e.target.value })} />
            </div>
            <div className="field">
              <label>Chi phí (VNĐ)</label>
              <VndInput value={form.amount} onChange={(value) => setForm({ ...form, amount: value })} />
            </div>
          </div>
          <div className="field">
            <label>Ghi chú</label>
            <textarea disabled={busy} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
          <div className="field">
            <label>Ngày thực hiện (mặc định hôm nay)</label>
            <input type="date" disabled={busy} value={form.performedAt} onChange={(e) => setForm({ ...form, performedAt: e.target.value })} />
            <small>Để trống sẽ ghi nhận thời điểm hiện tại.</small>
          </div>
          <div className="notice">Có thể bổ sung chi phí khi xe đã chốt, vào kho hoặc đã bán. Lịch sử được gắn trực tiếp với xe.</div>
          <div className="modal-actions">
            <button className="btn btn-outline" type="button" onClick={closeForm}>Hủy</button>
            <button disabled={busy} className="btn btn-primary" type="button" onClick={editing ? update : add}>Lưu</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
