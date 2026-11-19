// [TV2] Chỉ Admin: UC32, UC33   –   /api/admin/...
import http from '../api/http.js';

// ---------- Nhân viên ----------
export const listStaffs = (params = {}) => http.get('/api/admin/staffs', { params });
export const saveStaff = ({ userId, ...body }) =>
  (userId ? http.put(`/api/admin/staffs/${userId}`, body) : http.post('/api/admin/staffs', body));
export const setStaffStatus = (id, status, reason) =>
  (status ? http.post(`/api/admin/staffs/${id}/unlock`) : http.post(`/api/admin/staffs/${id}/lock`, { reason }));

// ---------- Khuyến mãi bồi thường (mã mẫu KM00000000) ----------
export const getCompensationTemplate = () => http.get('/api/admin/compensation-template');
export const updateCompensationTemplate = (body) => http.put('/api/admin/compensation-template', body);
export const listCompensationPromotions = () => http.get('/api/admin/compensation-promotions');
export const updateCompensationPromotion = ({ promotionId, ...body }) =>
  http.put(`/api/admin/compensation-promotions/${promotionId}`, body);
