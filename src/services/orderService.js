// [TV3] Đơn hàng của khách: UC09–UC13 (đặt hàng, thanh toán, hủy, trả hàng)
import http from '../api/http.js';

/** body: { items:[{variantId,colorId,quantity}], receiverCity, orderCode, shippingCode } */
export const previewOrder = (body) => http.post('/api/customer/orders/preview', body);
/** body: { items, receiver, note, paymentMethod, orderCode, shippingCode } */
export const createOrder = (body) => http.post('/api/customer/orders', body);

export const getMyOrders = () => http.get('/api/customer/orders');
export const getMyOrder = (id) => http.get(`/api/customer/orders/${id}`);
export const cancelOrder = (id, reason) => http.post(`/api/customer/orders/${id}/cancel`, { reason });

export const getPaymentQr = (id) => http.get(`/api/customer/orders/${id}/payment-qr`);
export const notifyPayment = (id) => http.post(`/api/customer/orders/${id}/payment-notify`);


/** Yêu cầu trả hàng – gửi multipart vì có video/ảnh */
export function createReturn(id, data) {
  const form = new FormData();
  form.append('returnReason', data.returnReason || '');
  form.append('note', data.note || '');
  form.append('quantities', JSON.stringify(data.quantities || {}));
  form.append('refundBankName', data.refundBankName || '');
  form.append('refundAccountNumber', data.refundAccountNumber || '');
  form.append('refundAccountName', data.refundAccountName || '');
  if (data.video) form.append('video', data.video);
  (data.images || []).forEach((f) => form.append('images', f));
  return http.post(`/api/customer/orders/${id}/return`, form);
}
