// [TV2] Khuyến mãi phía khách hàng: UC14 – mã khuyến mãi của tôi
// Endpoint: GET /api/customer/promotions
import http from '../api/http.js';

export const getMyPromotions = () => http.get('/api/customer/promotions');
