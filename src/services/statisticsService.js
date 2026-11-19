// [TV2 – Nguyên] Thống kê: UC31 (quy trình 17) – doanh thu, tồn kho, bán chạy, khuyến mãi
// Endpoint: /api/staff/statistics/...
import http from '../api/http.js';

// ---------- Thống kê ----------
/** Thống kê – params: { from: 'yyyy-MM-dd', to: 'yyyy-MM-dd' } */
export const getRevenueStats = (params) => http.get('/api/staff/statistics/revenue', { params });
/** params: { threshold: 5, category } */
export const getInventoryStats = (params) => http.get('/api/staff/statistics/inventory', { params });
/** params: { from, to, category, limit } */
export const getBestSellerStats = (params) => http.get('/api/staff/statistics/best-sellers', { params });
export const getPromotionStats = (params) => http.get('/api/staff/statistics/promotions', { params });
