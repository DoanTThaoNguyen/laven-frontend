// Trả hàng / giao thất bại phía nhân viên: UC26–UC28
// Endpoint: /api/staff/returns/... (ReturnController)
import http from '../api/http.js';
import { dayRange } from '../utils/order.js';

const path = (orderId) => `/api/staff/returns/${encodeURIComponent(orderId)}`;
const clean = (params) => Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value != null));

/** Trả Page<ReturnDetailResponse>. type: FAILED_DELIVERY | CUSTOMER_RETURN. from / to: ngày tạo phiếu (YYYY-MM-DD) */
export const listReturns = ({ status, type, reason, orderId, customerName, from, to, minRefund, maxRefund, page = 0, size = 12 } = {}) =>
  http.get('/api/staff/returns', {
    params: clean({
      status, returnType: type, returnReason: reason, orderId, customerName, ...dayRange(from, to),
      minRefundAmount: minRefund, maxRefundAmount: maxRefund, page, size,
    }),
  });
export const getReturn = (orderId) => http.get(path(orderId));
export const approveReturn = (orderId) => http.put(path(orderId) + '/approve');
export const rejectReturn = (orderId, reason) => http.put(path(orderId) + '/reject', null, { params: { reason } });
export const markInTransit = (orderId) => http.put(path(orderId) + '/in-transit');
/** items: [{ variantId, colorId, damagedQuantity, inspectionNote, receivedVariantId, receivedColorId }] */
export const receiveReturn = (orderId, items) => http.put(path(orderId) + '/receive', { items });

/** Danh sách biến thể–màu để chọn "món thực nhận" khi shop gửi nhầm (WRONG_ITEM) */
export async function listStockChoices() {
  const [products, variants, stocks] = await Promise.all([
    http.get('/api/staff/products'), http.get('/api/public/variants'), http.get('/api/staff/stocks'),
  ]);
  const productName = Object.fromEntries(products.map((p) => [p.productId, p.productName]));
  const variant = Object.fromEntries(variants.map((v) => [v.variantId, v]));
  return stocks.map(({ id, color }) => ({
    key: `${id.variantId}|${id.colorId}`,
    label: [productName[variant[id.variantId]?.productId], variant[id.variantId]?.size, color?.name].filter(Boolean).join(' · '),
  })).sort((a, b) => a.label.localeCompare(b.label, 'vi'));
}
