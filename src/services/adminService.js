// [TV2] Chỉ Admin: UC32, UC33   –   /api/admin/...  (AdminStaffController, PromotionController)
import http from '../api/http.js';
import { toPromotionRequest } from './promotionAdminService.js';

const orNull = (v) => (v === '' || v == null ? null : v);

// ---------- Nhân viên (6 API) ----------
export const listStaffs = () => http.get('/api/admin/staffs');
export const getStaff = (id) => http.get(`/api/admin/staffs/${id}`);
/** Tạo: CreateStaffRequest (có email, password). Sửa: UpdateStaffRequest (không đổi email, mật khẩu). */
export const saveStaff = ({ userId, ...f }) => {
  const common = {
    phone: orNull(f.phone), fullName: f.fullName, dateOfBirth: orNull(f.dateOfBirth), gender: orNull(f.gender),
    hireDate: orNull(f.hireDate), addressLine: orNull(f.addressLine), ward: orNull(f.ward), city: orNull(f.city),
  };
  return userId
    ? http.put(`/api/admin/staffs/${userId}`, common)
    : http.post('/api/admin/staffs', { ...common, email: f.email, password: f.password });
};
/** Khóa bắt buộc lý do: LockUserRequest { reason } */
export const setStaffStatus = (id, status, reason) =>
  (status ? http.post(`/api/admin/staffs/${id}/unlock`) : http.post(`/api/admin/staffs/${id}/lock`, { reason }));

// ---------- Khuyến mãi bồi thường (mã mẫu KM00000000) ----------
export const getCompensationTemplate = () => http.get('/api/admin/compensation-template');
/** CompensationTemplateRequest { discountType, discountValue, maxDiscountValue } – cả hai giá trị là % */
export const updateCompensationTemplate = (t) => http.put('/api/admin/compensation-template', {
  discountType: t.discountType,
  discountValue: t.discountValue === '' ? null : Number(t.discountValue),
  maxDiscountValue: t.maxDiscountValue === '' ? null : Number(t.maxDiscountValue),
});
export const listCompensationPromotions = () => http.get('/api/admin/compensation-promotions');
/** Body là PromotionRequest đầy đủ (backend giữ nguyên loại áp dụng của mã đã cấp) */
export const updateCompensationPromotion = ({ promotionId, ...p }) =>
  http.put(`/api/admin/compensation-promotions/${promotionId}`, toPromotionRequest(p));
