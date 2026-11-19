// [TV3] Trả hàng / giao thất bại phía nhân viên: UC26–UC28
// Endpoint: /api/staff/returns/...
import http from '../api/http.js';

// ---------- Trả hàng / giao thất bại ----------
export const listReturns = (params = {}) => http.get('/api/staff/returns', { params });
export const approveReturn = (orderId) => http.post(`/api/staff/returns/${orderId}/approve`);
export const rejectReturn = (orderId, rejectionReason) => http.post(`/api/staff/returns/${orderId}/reject`, { rejectionReason });
export const markInTransit = (orderId) => http.post(`/api/staff/returns/${orderId}/in-transit`);
/** items: [{ variantId, colorId, damagedQuantity, inspectionNote, receivedVariantId, receivedColorId }] */
export const receiveReturn = (orderId, items) => http.post(`/api/staff/returns/${orderId}/receive`, { items });
