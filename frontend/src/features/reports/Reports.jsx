import {exportTablePdf} from '../../lib/exportPdf';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { money } from '../../lib/storage';
const inclusiveEnd = ymd => { const d = new Date(`${ymd}T00:00:00.000Z`); if (Number.isNaN(d.getTime())) return ymd; d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
const localDate = () => { const parts=new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()); const get=t=>parts.find(p=>p.type===t)?.value; return `${get('year')}-${get('month')}-${get('day')}`; };
const date = d => d ? new Date(d).toLocaleString('vi-VN') : '—';

const cards = [
  ['salesRevenue','Doanh thu xe đã bán','Ghi nhận theo ngày chốt bán'],
  ['receipts','Tiền thực nhận','Bao gồm cọc và thanh toán trong kỳ'],
  ['costOfCarsSold','Giá vốn xe đã bán','Giá mua + bảo dưỡng của xe đã bán'],
  ['estimatedProfit','Lợi nhuận tạm tính','Chưa gồm thuế, lương và chi phí chưa nhập'],
  ['purchaseCashOut','Chi mua xe trong kỳ','Dựa trên ngày tiếp nhận hồ sơ xe'],
  ['salesCommissions','Hoa hồng trong kỳ','Chi hoa hồng ghi nhận theo người nhận'],
  ['depositForfeitureIncome','Tiền cọc khách bỏ','Thu nhập khác từ cọc bị giữ lại'],
  ['depositRefundCash','Tiền hoàn và đền cọc','Dòng tiền ra do hoàn cọc / đền cọc'],
  ['maintenanceCashOut','Chi bảo dưỡng trong kỳ','Tất cả xe, kể cả chưa bán'],
  ['operatingExpenses','Chi phí vận hành','Theo ngày chi phí đã nhập'],
  ['postSaleMaintenance','Bảo dưỡng sau khi đã bán','Ghi nhận trong kỳ phát sinh, không sửa lãi tháng bán'],
  ['postSaleDocuments','Hồ sơ phát sinh sau bán','Phản ánh vào kỳ phát sinh'],
  ['documentCashOut','Chi phí rút hồ sơ xe','Dựa trên ngày tạo hồ sơ rút giấy tờ'],
  ['warrantyExpenses','Chi phí hậu mãi','Theo ngày bảo hành đã nhập'],
  ['totalCashOut','Tổng chi ghi nhận','Chi mua xe + bảo dưỡng + vận hành + bảo hành'],
  ['estimatedCashFlow','Dòng tiền tạm tính','Tiền thu trừ tổng chi trong kỳ'],
];
export default function Reports({liveVersion=0}) {
  const [period,setPeriod] = useState('month');
  const [anchor,setAnchor] = useState(localDate());
  const today = localDate();
  const [fromDate,setFromDate] = useState(`${today.slice(0, 8)}01`);
  const [toDate,setToDate] = useState(today);
  const [data,setData] = useState(null);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState('');
  const [refresh,setRefresh] = useState(0);
  const [carReport,setCarReport]=useState(null);
  useEffect(() => {
    setLoading(true); setError(''); setData(null);
    // API helper doesn't yet expose signal to all screens; this page uses a guarded promise.
    if (period === 'range' && fromDate > toDate) { setLoading(false); setError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.'); return; }
    let active = true;
    const query = period === 'range'
      ? `period=range&from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`
      : `period=${encodeURIComponent(period)}&anchor=${encodeURIComponent(anchor)}`;
    api(`/reports/finance?${query}`)
      .then(res => { if (active) setData(res); })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [period,anchor,fromDate,toDate,refresh,liveVersion]);
  return <div className="page-content finance-v4">
    <div className="page-toolbar"><div><div className="eyebrow">MANAGEMENT REPORTS · ADMIN ONLY</div><h2>Báo cáo tài chính</h2><p>Báo cáo theo tuần, tháng hoặc từ ngày đến ngày, múi giờ Việt Nam. Dữ liệu tài chính chỉ gửi tới tài khoản Admin.</p></div></div>
    <div className="panel finance-controls"><div className="report-filters">
      <div className="field"><label htmlFor="finance-period">Kỳ báo cáo</label><select id="finance-period" value={period} onChange={e=>setPeriod(e.target.value)}><option value="week">Theo tuần (Thứ 2 – Chủ nhật)</option><option value="month">Theo tháng</option><option value="range">Từ ngày đến ngày</option></select></div>
      {period==='range'?<>
        <div className="field"><label htmlFor="finance-from">Từ ngày</label><input id="finance-from" type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)}/></div>
        <div className="field"><label htmlFor="finance-to">Đến ngày</label><input id="finance-to" type="date" value={toDate} onChange={e=>setToDate(e.target.value)}/></div>
      </>:<div className="field"><label htmlFor="finance-anchor">Chọn ngày trong kỳ</label><input id="finance-anchor" type="date" value={anchor} onChange={e=>setAnchor(e.target.value)}/></div>}
      <div className="report-actions"><button className="btn btn-outline" onClick={()=>setRefresh(n=>n+1)} disabled={loading}>{loading?'Đang tải...':'↻ Làm mới'}</button>{data&&<button className="btn btn-primary" disabled={loading} onClick={()=>exportTablePdf({title:'BÁO CÁO TÀI CHÍNH TẠM TÍNH',subtitle:`Kỳ ${data.range.startDate} đến ${inclusiveEnd(data.range.endDateExclusive)}, gồm ngày cuối. Tài liệu nội bộ, chừa chỗ ký tên và đóng dấu.`,columns:[{key:'label',label:'CHỈ TIÊU',weight:2},{key:'value',label:'SỐ TIỀN',weight:1}],rows:cards.map(([key,label])=>({label,value:money(data.summary[key])})),summary:[{label:'DÒNG TIỀN TẠM TÍNH',value:money(data.summary.estimatedCashFlow)},...(data.employeeBalances||[]).flatMap(row=>[{label:`${row.name} đã nhận`,value:money(row.received)},{label:`${row.name} đã xài`,value:money(row.spent)},{label:`${row.name} còn lại`,value:money(row.remaining)}])],filename:`bao-cao-tai-chinh-${data.range.startDate}.pdf`,signoff:true})}>Xuất PDF ký đóng dấu</button>}</div>
    </div>
      {data&&<div className="report-range">Từ <b>{data.range.startDate}</b> đến <b>{inclusiveEnd(data.range.endDateExclusive)}</b> · gồm ngày cuối · Múi giờ Asia/Ho_Chi_Minh</div>}
    </div>
    {loading&&<div className="empty">Đang tải báo cáo...</div>}
    {error&&<div className="app-error inline-error">{error}</div>}
    {data&&<>
      <div className="finance-stats">{cards.map(([key,label,subtitle])=><div className={`finance-stat ${['estimatedProfit','estimatedCashFlow'].includes(key)?'finance-highlight':''} ${['estimatedProfit','estimatedCashFlow'].includes(key)&&Number(data.summary[key])<0?'finance-loss':''}`} key={key}><small>{label}</small><strong className={Number(data.summary[key])<0?'money-loss':''}>{money(data.summary[key])}</strong><span>{subtitle}</span></div>)}</div>
      <div className="report-panels">
        <div className="panel"><div className="panel-head"><div><h3>Xe xác nhận bán trong kỳ</h3><p>{data.summary.soldCount} xe đã có hồ sơ người mua</p></div></div><div className="table-wrap"><table><thead><tr><th>XE</th><th>NGƯỜI MUA</th><th>NGÀY BÁN</th><th>GIÁ BÁN</th><th>GIÁ VỐN</th><th>LÃI GỘP TẠM TÍNH</th></tr></thead><tbody>{data.soldCars.map(c=><tr key={c.carId}><td><button className="btn btn-outline btn-sm" onClick={async()=>{try{setCarReport(await api(`/reports/cars/${c.carId}`))}catch(e){alert(e.message)}}}><b>{c.plate}</b></button><small>{c.vehicle}</small></td><td>{c.buyer}</td><td>{date(c.soldAt)}</td><td>{money(c.revenue)}</td><td>{money(c.cost)}</td><td className={Number(c.revenue)-Number(c.cost)<0?'money-loss':''}><b>{money(c.revenue-c.cost)}</b></td></tr>)}</tbody></table>{!data.soldCars.length&&<div className="empty empty-inline">Chưa có xe chốt bán trong kỳ.</div>}</div></div>
        <div className="panel"><div className="panel-head"><div><h3>Dòng tiền thực nhận</h3><p>Liệt kê các khoản cọc và thanh toán phát sinh trong kỳ</p></div></div><div className="table-wrap"><table><thead><tr><th>NGÀY THU</th><th>XE</th><th>KHÁCH</th><th>LOẠI THU</th><th>SỐ TIỀN</th></tr></thead><tbody>{data.paymentHistory.map(p=><tr key={p.id}><td>{date(p.receivedAt)}</td><td>{p.car}</td><td>{p.buyer}</td><td>{p.kind==='DEPOSIT'?'Cọc':'Thanh toán'}</td><td><b>{money(p.amount)}</b></td></tr>)}</tbody></table>{!data.paymentHistory.length&&<div className="empty empty-inline">Chưa phát sinh thu tiền trong kỳ.</div>}</div></div>
      </div>
      <div className="panel" style={{padding:16}}><div className="panel-head"><div><h3>Quỹ nhân viên trong kỳ</h3><p>Đã nhận là tiền admin bàn giao. Đã xài là chi phí gắn với nhân viên. Còn lại = đã nhận − đã xài.</p></div></div><div className="table-wrap"><table><thead><tr><th>NHÂN VIÊN</th><th>ĐÃ NHẬN</th><th>ĐÃ XÀI</th><th>CÒN LẠI</th></tr></thead><tbody>{(data.employeeBalances||[]).map(row=><tr key={row.employeeId}><td>{row.name}</td><td>{money(row.received)}</td><td>{money(row.spent)}</td><td className={row.remaining<0?'money-loss':''}><b>{money(row.remaining)}</b></td></tr>)}</tbody></table>{!(data.employeeBalances||[]).length&&<div className="empty empty-inline">Chưa có tiền bàn giao hoặc chi phí nhân viên trong kỳ.</div>}</div></div>
      <div className="report-panels"><div className="panel" style={{padding:16}}><h3>Chi phí theo nhân viên</h3>{(data.byEmployee||[]).map(x=><p key={x.employeeId}>{x.name||x.employeeId}: <b>{money(x.total)}</b></p>)}</div><div className="panel" style={{padding:16}}><h3>Chi phí theo nhóm</h3>{(data.byExpenseCategory||[]).map(x=><p key={x.category}>{x.category}: <b>{money(x.total)}</b></p>)}</div></div><div className="panel" style={{padding:16}}><h3>Chi phí theo từng mục diễn giải</h3>{(data.byExpenseItem||[]).map(x=><p key={x.description}>{x.description}: <b>{money(x.total)}</b></p>)}</div>{carReport&&<div className="panel" style={{padding:20}}><h3>Báo cáo riêng xe {carReport.plate} · {carReport.carName}</h3><p>Giá mua: {money(carReport.purchase)} · Hồ sơ: {money(carReport.documentCost)} · Bảo dưỡng: {money(carReport.maintenance)} · Hậu mãi: {money(carReport.warranty)} · Hoa hồng: {money(carReport.commission)}</p><p>Giá bán: {money(carReport.revenue)} · Chi phí xử lý cọc: {money(carReport.refunds)} · Lãi tạm tính: <b>{money(carReport.profit)}</b></p><button className="btn btn-primary btn-sm" onClick={()=>exportTablePdf({title:'BÁO CÁO TÀI CHÍNH THEO XE',subtitle:`Xe: ${carReport.carName} · Biển số: ${carReport.plate}`,columns:[{key:'item',label:'HẠNG MỤC',weight:2},{key:'amount',label:'GIÁ TRỊ (VNĐ)',weight:1}],rows:[['Giá mua',carReport.purchase],['Bảo dưỡng',carReport.maintenance],['Chi phí hồ sơ',carReport.documentCost],['Hậu mãi',carReport.warranty],['Hoa hồng',carReport.commission],['Thu nhập giữ cọc',carReport.forfeited],['Chi phí hoàn/đền cọc',carReport.refunds],['Giá bán',carReport.revenue],['Lãi/lỗ tạm tính',carReport.profit]].map(([item,amount])=>({item,amount:money(amount)})),summary:[{label:'LÃI / LỖ TẠM TÍNH',value:money(carReport.profit)}],filename:`bao-cao-xe-${carReport.plate}.pdf`,signoff:true})}>↓ Xuất PDF chiếc xe</button> <button className="btn btn-outline btn-sm" onClick={()=>setCarReport(null)}>Đóng</button></div>}<div className="panel finance-explanation"><h3>Nguyên tắc báo cáo</h3><p>Doanh thu chỉ ghi nhận khi Admin xác nhận bán xe. Tiền cọc được tính trong dòng tiền thực nhận, không cộng thêm một lần vào doanh thu bán xe. Giá vốn xe đã bán gồm giá thu mua và bảo dưỡng; chi bảo dưỡng xe chưa bán được theo dõi là dòng tiền chi, không trừ hai lần trong lợi nhuận.</p><p>Lợi nhuận là ước tính quản trị dựa trên dữ liệu đã nhập, chưa bao gồm thuế, phí tài chính và các chi phí chưa ghi nhận. Chi mua xe được phân kỳ theo ngày tạo hồ sơ vì hệ thống V3 chưa có trường ngày chi trả thu mua độc lập.</p>{data.summary.legacySoldCount>0&&<p className="report-warning">Có {data.summary.legacySoldCount} xe trạng thái Đã bán từ phiên bản cũ nhưng chưa có hồ sơ giao dịch mới. Các xe này chưa được đưa vào số liệu doanh thu/lợi nhuận theo giao dịch V4; cần đối soát và bổ sung dữ liệu lịch sử.</p>}</div>
    </>}
  </div>;
}
