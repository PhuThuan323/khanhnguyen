// Định dạng hiển thị; dữ liệu nghiệp vụ phải lấy từ backend, không lưu LocalStorage.
export const money=(n=0)=>new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0}).format(Number(n)||0);
export const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
export const statusText={INSPECTION:'Chờ kiểm định',MAINTENANCE:'Đang bảo dưỡng',READY_FOR_REVIEW:'Chờ duyệt giá',FOR_SALE:'Đang bán',CUSTOMER_CLOSED:'Khách đã chốt',DEPOSITED:'Đã đặt cọc',SOLD:'Đã bán',CANCELLED:'Đã hủy'};

export const vnDate=(value)=>{if(!value)return "";const d=new Date(value);return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)};
export const vnToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const calendarDay=ymd=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(ymd||''))return null;const date=new Date(`${ymd}T00:00:00.000Z`);return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===ymd?date:null};
/** Inclusive Vietnam calendar window. Week is Monday–Sunday, matching the finance report. */
export function inclusivePeriod(period,anchor,from,to){
 if(period==='range'){const start=calendarDay(from),end=calendarDay(to);if(!start||!end)return {error:'Chọn đủ từ ngày đến ngày.'};if(start>end)return {error:'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.'};return {start:from,end:to};}
 const day=calendarDay(anchor);if(!day)return {error:'Ngày trong kỳ không hợp lệ.'};
 if(period==='day')return {start:anchor,end:anchor};
 if(period==='week'){const weekday=(day.getUTCDay()+6)%7;const start=new Date(day.getTime()-weekday*86400000);const end=new Date(start.getTime()+6*86400000);return {start:start.toISOString().slice(0,10),end:end.toISOString().slice(0,10)};}
 const start=new Date(Date.UTC(day.getUTCFullYear(),day.getUTCMonth(),1));const end=new Date(Date.UTC(day.getUTCFullYear(),day.getUTCMonth()+1,0));return {start:start.toISOString().slice(0,10),end:end.toISOString().slice(0,10)};
}
