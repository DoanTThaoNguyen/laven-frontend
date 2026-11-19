// Định dạng tiền, ngày và nhãn tiếng Việt cho các enum trong tài liệu LAVEN.

export const money = (v) => (v ?? 0).toLocaleString('vi-VN') + 'đ';

/** '2026-11-12 07:43:21' hoặc ISO → Date */
export function toDate(v) {
  if (!v) return null;
  if (v instanceof Date) return v;
  return new Date(String(v).replace(' ', 'T'));
}
const pad = (n) => String(n).padStart(2, '0');
export function fmtDate(v) {
  const d = toDate(v);
  return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '—';
}
export function fmtDateTime(v) {
  const d = toDate(v);
  return d ? `${fmtDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}` : '—';
}
/** Chuỗi lưu DB dạng 'yyyy-MM-dd HH:mm:ss' */
export function nowStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
export function todayStr() {
  return nowStr().slice(0, 10);
}
export function addDays(v, days) {
  const d = toDate(v);
  return new Date(d.getTime() + days * 86400000);
}
export const initials = (name = '') =>
  name.trim().split(/\s+/).slice(-2).map((w) => w[0]).join('').toUpperCase();

// ---------- Enum → nhãn + màu badge ----------
export const ORDER_STATUS = {
  PENDING: { label: 'Chờ xác nhận', tone: 'warning' },
  CONFIRMED: { label: 'Đang xử lý', tone: 'info' },
  SHIPPING: { label: 'Đang vận chuyển', tone: 'info' },
  DELIVERED: { label: 'Đã giao', tone: 'accent' },
  COMPLETED: { label: 'Hoàn thành', tone: 'success' },
  CANCELLED: { label: 'Đã hủy', tone: 'neutral' },
  DELIVERY_FAILED: { label: 'Giao thất bại', tone: 'danger' },
  RETURNED: { label: 'Trả hàng', tone: 'danger' },
};
export const PAYMENT_STATUS = {
  PENDING: { label: 'Chờ thanh toán', tone: 'neutral' },
  WAITING: { label: 'Chờ xác nhận thanh toán', tone: 'warning' },
  PAID: { label: 'Đã thanh toán', tone: 'success' },
  FAILED: { label: 'Thanh toán thất bại', tone: 'danger' },
  REFUND_PENDING: { label: 'Chờ hoàn tiền', tone: 'warning' },
  REFUNDED: { label: 'Đã hoàn tiền', tone: 'info' },
};
export const PAYMENT_METHOD = { COD: 'Thanh toán khi nhận hàng (COD)', BANK_TRANSFER: 'Chuyển khoản VietQR' };
export const RETURN_STATUS = {
  REQUESTED: { label: 'Chờ duyệt', tone: 'warning' },
  APPROVED: { label: 'Đã duyệt – chờ gửi hàng', tone: 'info' },
  REJECTED: { label: 'Từ chối', tone: 'neutral' },
  IN_TRANSIT: { label: 'Hàng đang về', tone: 'accent' },
  RECEIVED: { label: 'Đã nhận hàng', tone: 'success' },
};
export const RETURN_TYPE = { FAILED_DELIVERY: 'Giao thất bại', CUSTOMER_RETURN: 'Khách trả hàng' };
export const RETURN_REASON = {
  NOT_AS_DESCRIBED: 'Không khớp mô tả (thiếu phụ kiện…)',
  MANUFACTURER_DEFECT: 'Hư hỏng do nhà sản xuất',
  WRONG_ITEM: 'Gửi sai mặt hàng / màu / kích cỡ',
  OTHER: 'Lỗi khác của cửa hàng',
  NOT_RECEIVED: 'Không nhận được hàng',
};
export const ROLE = { CUSTOMER: 'Khách hàng', STAFF: 'Nhân viên', ADMIN: 'Quản trị viên' };
export const APPLY_TYPE = { PRODUCT: 'Theo sản phẩm', ORDER: 'Giảm đơn hàng', SHIPPING: 'Giảm phí vận chuyển' };
export const DISCOUNT_TYPE = { PERCENT: 'Phần trăm', FIXED_AMOUNT: 'Số tiền' };

export function discountText(p) {
  if (!p) return '';
  if (p.discountType === 'PERCENT') {
    return `Giảm ${p.discountValue}%` + (p.maxDiscountValue > 0 ? ` (tối đa ${money(p.maxDiscountValue)})` : '');
  }
  return `Giảm ${money(p.discountValue)}`;
}
