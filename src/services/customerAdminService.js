// [TV2] Quản lý khách hàng (xem, khóa, mở khóa): UC30
// Endpoint: /api/staff/customers/...
import http from '../api/http.js';

// ---------- Khách hàng ----------
export const listCustomers = (params = {}) => http.get('/api/staff/customers', { params });
export const getCustomer = (id) => http.get(`/api/staff/customers/${id}`);
export const lockUser = (id, reason) => http.post(`/api/staff/customers/${id}/lock`, { reason });
export const unlockUser = (id) => http.post(`/api/staff/customers/${id}/unlock`);
