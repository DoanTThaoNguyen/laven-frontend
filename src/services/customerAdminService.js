// [TV2] Quản lý khách hàng (xem, khóa, mở khóa): UC30
// Endpoint: /api/staff/customers/...  (StaffCustomerController) – trả UserResponse
import http from '../api/http.js';

// ---------- Khách hàng ----------
/** GET /api/staff/customers?keyword= (tên, email, số điện thoại); keyword trống = tất cả */
export const listCustomers = (keyword) => http.get('/api/staff/customers', { params: keyword ? { keyword } : {} });
export const getCustomer = (id) => http.get(`/api/staff/customers/${id}`);
export const lockUser = (id, reason) => http.post(`/api/staff/customers/${id}/lock`, { reason });
export const unlockUser = (id) => http.post(`/api/staff/customers/${id}/unlock`);
