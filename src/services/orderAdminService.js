// [TV3] Quản lý đơn hàng phía nhân viên: UC21–UC25 (xác nhận, giao hàng, thanh toán, hoàn tiền, hủy + mã bồi thường)
// Endpoint: /api/staff/orders/...
import http from '../api/http.js';

// ---------- Đơn hàng ----------
/** params: { status, paymentStatus, paymentMethod, keyword, customerId } */
export const listOrders = (params = {}) => http.get('/api/staff/orders', { params });
export const getOrder = (id) => http.get(`/api/staff/orders/${id}`);
/** status: CONFIRMED | SHIPPING | DELIVERED | COMPLETED | DELIVERY_FAILED;  extra: { trackingCode, note } */
export const updateOrderStatus = (id, status, extra = {}) => http.put(`/api/staff/orders/${id}/status`, { status, ...extra });
/** result: PAID | FAILED | REFUNDED */
export const updatePayment = (id, result) => http.put(`/api/staff/orders/${id}/payment`, { result });
/** Trả { order, compensation } – mã bồi thường cấp cho khách */
export const cancelByStaff = (id, reason) => http.post(`/api/staff/orders/${id}/cancel`, { reason });
