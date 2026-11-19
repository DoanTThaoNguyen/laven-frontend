// [TV2] Quản lý khuyến mãi công khai: UC29
// Endpoint: /api/staff/promotions
import http from '../api/http.js';

// ---------- Khuyến mãi ----------
export const listPromotions = (params = {}) => http.get('/api/staff/promotions', { params });
export const savePromotion = ({ promotionId, ...body }) =>
  (promotionId ? http.put(`/api/staff/promotions/${promotionId}`, body) : http.post('/api/staff/promotions', body));
export const setPromotionStatus = (id, status) => http.put(`/api/staff/promotions/${id}/status`, { status });
