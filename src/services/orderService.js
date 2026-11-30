// Đơn hàng của khách: UC09–UC13 (đặt hàng, thanh toán, hủy, trả hàng)
// Endpoint: /api/customer/orders/... (OrderController, ReturnController)
import http from '../api/http.js';
import { toDetails } from '../utils/order.js';

const ordersPath = '/api/customer/orders';
const orderPath = (id) => ordersPath + '/' + encodeURIComponent(id);

const promotionCodes = ({ orderCode, shippingCode }) => ({
  orderPromotionCode: orderCode || null,
  shippingPromotionCode: shippingCode || null,
});

/** body: { items, receiverCity, paymentMethod, orderCode, shippingCode } */
export function previewOrder({ items, receiverCity, paymentMethod, ...codes }) {
  return http.post(ordersPath + '/preview', { items, receiverCity, paymentMethod, ...promotionCodes(codes) });
}

/** body: { items, receiver: {receiverName, receiverPhone, receiverAddressLine, receiverWard, receiverCity}, note, paymentMethod, orderCode, shippingCode } */
export function createOrder({ items, receiver, note, paymentMethod, ...codes }) {
  return http.post(ordersPath, { items, ...receiver, note: note || null, paymentMethod, ...promotionCodes(codes) });
}

/** Trả Page: { content, totalElements, totalPages }. sort = 'oldest' → cũ nhất trước, mặc định mới nhất trước */
export const getMyOrders = ({ status, sort, page = 0, size = 10 } = {}) =>
  http.get(ordersPath, { params: { orderStatus: status || undefined, sortDirection: sort === 'oldest' ? 'ASC' : undefined, page, size } });

export async function getMyOrder(id) {
  const order = await http.get(orderPath(id));
  return { ...order, details: toDetails(order.items) };
}

export const cancelOrder = (id, reason) => http.post(orderPath(id) + '/cancel', null, { params: { reason } });

// Trang VietQR (TV1) đọc các tên bankId, accountNo, content, qrUrl
export async function getPaymentQr(id) {
  const qr = await http.get(orderPath(id) + '/payment-qr');
  return { ...qr, bankId: qr.bankName, accountNo: qr.bankAccount, content: qr.transferContent, qrUrl: qr.qrCodeUrl };
}
export const notifyPayment = (id) => http.post(orderPath(id) + '/payment-notify');

/** Yêu cầu trả hàng – multipart vì có video/ảnh. quantities: { 'variantId|colorId': số lượng } */
export function createReturn(id, data) {
  const form = new FormData();
  form.append('returnReason', data.returnReason);
  if (data.note) form.append('note', data.note);
  Object.entries(data.quantities ?? {}).filter(([, quantity]) => quantity > 0).forEach(([key, quantity], index) => {
    const [variantId, colorId] = key.split('|');
    form.append(`items[${index}].variantId`, variantId);
    form.append(`items[${index}].colorId`, colorId);
    form.append(`items[${index}].quantity`, quantity);
  });
  ['refundBankName', 'refundAccountNumber', 'refundAccountName'].forEach((name) => {
    if (data[name]) form.append(name, data[name]);
  });
  if (data.video?.size > 0) form.append('videos', data.video);
  (data.images ?? []).forEach((file) => form.append('images', file));
  return http.post(orderPath(id) + '/return', form);
}
