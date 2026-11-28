// [TV1] Dashboard – tổng quan khi nhân viên vào trang quản trị
// Endpoint: GET /api/staff/dashboard
import http from '../api/http.js';

/** Việc cần làm, đơn mới nhất, đơn theo trạng thái, cảnh báo kho */
export const getDashboard = () => http.get('/api/staff/dashboard', { params: { details: false } });
export const getDashboardSales = (period) => http.get('/api/staff/dashboard/sales', { params: { period } });
