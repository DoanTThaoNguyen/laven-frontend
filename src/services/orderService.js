// [TV3] Đơn hàng của khách: UC09–UC13 (đặt hàng, thanh toán, hủy, trả hàng)
import http, { USE_MOCK } from '../api/http.js';

const ordersPath = '/api/customer/orders';
const orderPath = (id) => ordersPath + '/' + encodeURIComponent(id);

function promotionFields({ orderCode, shippingCode }) {
  return { orderPromotionCode: orderCode || null, shippingPromotionCode: shippingCode || null };
}

export function previewOrder(body) {
  const { items, receiverCity, paymentMethod } = body;
  return http.post(ordersPath + '/preview', USE_MOCK ? body : { items, receiverCity, paymentMethod, ...promotionFields(body) });
}

export function createOrder(body) {
  const { items, receiver, note, paymentMethod } = body;
  return http.post(ordersPath, USE_MOCK ? body : { items, ...receiver, note, paymentMethod, ...promotionFields(body) });
}

export async function getMyOrders({ status, page = 0, size = 10 } = {}) {
  const response = await http.get(ordersPath, { params: { orderStatus: status || undefined, page, size } });
  if (!Array.isArray(response)) return response;
  const matching = status ? response.filter((order) => order.orderStatus === status) : response;
  return { content: matching.slice(page * size, (page + 1) * size), totalElements: matching.length, totalPages: Math.ceil(matching.length / size) };
}

export async function getMyOrder(id) {
  const order = await http.get(orderPath(id));
  if (Array.isArray(order.details)) return order;
  return {
    ...order,
    details: (order.items ?? []).map((item) => ({
      ...item, key: `${item.variantId}|${item.colorId}`,
      product: { productId: item.productId, displayName: item.productDisplayName ?? item.productName, imageUrl: item.imageUrl },
      variant: { size: item.variantSize ?? item.size },
      color: { name: item.colorName },
    })),
  };
}

export const cancelOrder = (id, reason) => USE_MOCK
  ? http.post(orderPath(id) + '/cancel', { reason })
  : http.post(orderPath(id) + '/cancel', null, { params: { reason } });

export async function getPaymentQr(id) {
  const qr = await http.get(orderPath(id) + '/payment-qr');
  return {
    ...qr, bankId: qr.bankName ?? qr.bankId, accountNo: qr.bankAccount ?? qr.accountNo,
    content: qr.transferContent ?? qr.content, qrUrl: qr.qrCodeUrl ?? qr.qrUrl,
  };
}
export const notifyPayment = (id) => http.post(orderPath(id) + '/payment-notify');

/** Yêu cầu trả hàng – gửi multipart vì có video/ảnh */
export function createReturn(id, data) {
  const form = new FormData();
  form.append('returnReason', data.returnReason || '');
  form.append('note', data.note || '');
  if (USE_MOCK) {
    form.append('quantities', JSON.stringify(data.quantities || {}));
  } else {
    const items = Object.entries(data.quantities ?? {}).filter(([, quantity]) => quantity > 0);
    items.forEach(([key, quantity], index) => {
      const [variantId, colorId] = key.split('|');
      form.append(`items[${index}].variantId`, variantId);
      form.append(`items[${index}].colorId`, colorId);
      form.append(`items[${index}].quantity`, quantity);
    });
  }
  form.append('refundBankName', data.refundBankName || '');
  form.append('refundAccountNumber', data.refundAccountNumber || '');
  form.append('refundAccountName', data.refundAccountName || '');
  if (data.video?.size > 0) form.append(USE_MOCK ? 'video' : 'videos', data.video);
  (data.images || []).forEach((f) => form.append('images', f));
  return http.post(orderPath(id) + '/return', form);
}
