// Nhóm API Quản trị (Admin): UC32, UC33
// Endpoint thật: /api/admin/staffs, /api/admin/compensation-template, /api/admin/compensation-promotions
import { db, save, fail, genId, byId, requireRole } from '../store.js';
import { currentUser } from '../session.js';
import { toUserResponse } from './auth.js';
import { validatePromotion, toPromotionResponse } from './staff.js';
import { todayStr } from '../../utils/format.js';

const admin = () => requireRole(currentUser(), 'ADMIN');
const GMAIL = /^[A-Za-z0-9._%+-]+@gmail\.com$/;

/** GET /api/admin/staffs */
export async function listStaffs() {
  admin();
  return db.users.filter((u) => u.role === 'STAFF' || u.role === 'ADMIN').map(toUserResponse);
}

/** GET /api/admin/staffs/{id} */
export async function getStaff(id) {
  admin();
  const u = byId.user(id);
  if (!u || (u.role !== 'STAFF' && u.role !== 'ADMIN')) fail(404, 'Không tìm thấy nhân viên');
  return toUserResponse(u);
}

/** POST /api/admin/staffs (CreateStaffRequest) | PUT /api/admin/staffs/{id} (UpdateStaffRequest) */
export async function saveStaff(s) {
  admin();
  if (!s.fullName?.trim()) fail(400, 'Họ tên không được rỗng');
  const old = s.userId ? byId.user(s.userId) : null;
  if (s.userId && !old) fail(404, 'Không tìm thấy nhân viên');
  const email = old ? old.email : s.email; // UpdateStaffRequest không có email → giữ nguyên
  if (!GMAIL.test(email || '')) fail(400, 'Email phải có đuôi @gmail.com');
  if (db.users.some((u) => u.email.toLowerCase() === email.toLowerCase() && u.userId !== s.userId)) fail(409, 'Email đã được sử dụng');
  if (s.phone && !/^0\d{9}$/.test(s.phone)) fail(400, 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0');
  if (!s.hireDate) fail(400, 'Ngày vào làm là bắt buộc');
  if (!s.userId && (s.password || '').length < 8) fail(400, 'Mật khẩu tối thiểu 8 ký tự');
  const fields = {
    fullName: s.fullName.trim(), email: email.trim(), phone: s.phone || null, addressLine: s.addressLine || null,
    ward: s.ward || null, city: s.city || null, dateOfBirth: s.dateOfBirth || null, gender: s.gender || null, hireDate: s.hireDate,
  };
  let u = old;
  if (u) Object.assign(u, fields);
  else { u = { userId: genId('USR'), ...fields, role: 'STAFF', status: true, lockedDate: null, lockedReason: null, pendingLock: false }; db.users.push(u); }
  save();
  return toUserResponse(u);
}

/** POST /api/admin/staffs/{id}/lock | unlock */
export async function setStaffStatus(id, status, reason) {
  admin();
  const u = byId.user(id);
  if (u.userId === currentUser().userId) fail(409, 'Không thể khóa chính tài khoản đang đăng nhập');
  if (!status && !reason?.trim()) fail(400, 'Khóa tài khoản phải ghi lý do');
  Object.assign(u, status ? { status: true, lockedDate: null, lockedReason: null } : { status: false, lockedDate: todayStr(), lockedReason: reason.trim() });
  save();
  return toUserResponse(u);
}

/** GET /api/admin/compensation-template – mã mẫu KM00000000 */
export async function getCompensationTemplate() {
  admin();
  return toPromotionResponse(db.promotions.find((p) => p.code === 'KM00000000'));
}
/** PUT /api/admin/compensation-template */
export async function updateCompensationTemplate(t) {
  admin();
  const v = Number(t.discountValue), m = Number(t.maxDiscountValue);
  if (!(v > 0 && v <= 100)) fail(400, 'Giá trị phải là phần trăm từ 1 đến 100');
  if (!(m >= 0 && m <= 100)) fail(400, 'Mức tối đa phải là phần trăm từ 0 đến 100');
  const T = db.promotions.find((p) => p.code === 'KM00000000');
  Object.assign(T, { discountType: t.discountType, discountValue: v, maxDiscountValue: m });
  save();
  return toPromotionResponse(T);
}
/** GET /api/admin/compensation-promotions */
export async function listCompensationPromotions() {
  admin();
  return db.promotions.filter((p) => p.customerId).map(toPromotionResponse);
}
/** PUT /api/admin/compensation-promotions/{id} */
export async function updateCompensationPromotion(p) {
  admin();
  validatePromotion(p);
  Object.assign(byId.promotion(p.promotionId), {
    discountValue: Number(p.discountValue), maxDiscountValue: Number(p.maxDiscountValue) || 0,
    startDate: p.startDate, endDate: p.endDate, status: p.status ?? byId.promotion(p.promotionId).status,
  });
  save();
  return toPromotionResponse(byId.promotion(p.promotionId));
}
