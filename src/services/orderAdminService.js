// Quản lý đơn hàng phía nhân viên: UC21–UC25 (xác nhận, giao hàng, thanh toán, hoàn tiền, hủy + mã bồi thường)
// Endpoint: /api/staff/orders/... (OrderController, ManualBankPaymentController)
import http from '../api/http.js';
import { dayRange, toDetails } from '../utils/order.js';

const base = '/api/staff/orders';
const path = (id) => `${base}/${encodeURIComponent(id)}`;
const clean = (params) => Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value != null));

/** Trả Page<StaffOrderSummaryResponse>. status → orderStatus của backend.
 *  from / to: ngày đặt (YYYY-MM-DD). products: 'PRO1,PRO2' (đơn có ít nhất một trong các sản phẩm)
 *  sort = 'oldest' → ngày đặt cũ nhất trước, mặc định mới nhất trước */
export const listOrders = ({ status, paymentStatus, paymentMethod, orderId, customerName, from, to, minTotal, maxTotal, products, sort, page = 0, size = 12 } = {}) =>
  http.get(base, {
    params: clean({
      orderStatus: status, paymentStatus, paymentMethod, orderId, customerName, ...dayRange(from, to),
      minTotalAmount: minTotal, maxTotalAmount: maxTotal, productIds: products,
      sortDirection: sort === 'oldest' ? 'ASC' : undefined, page, size,
    }),
  });

/** Sản phẩm cho ô lọc: [{ productId, productName, brand }] */
export const listProductOptions = () => http.get('/api/staff/products');

export async function getOrder(id) {
  const order = await http.get(path(id));
  return { ...order, details: toDetails(order.items) };
}

/** status: CONFIRMED | SHIPPING (bắt buộc trackingCode) | DELIVERED | DELIVERY_FAILED | COMPLETED */
export const updateOrderStatus = (id, status, trackingCode) =>
  http.put(path(id) + '/status', null, { params: clean({ status, trackingCode }) });

/** paymentStatus: PAID | FAILED | REFUNDED */
export const updatePayment = (id, paymentStatus) =>
  http.put(path(id) + '/payment', null, { params: { paymentStatus } });

/** Hệ thống tự cấp mã bồi thường cho khách */
export const cancelByStaff = (id, reason) =>
  http.put(path(id) + '/cancel', null, { params: { reason } });

/** Hủy nhiều đơn cùng lý do (tất cả hoặc không). Backend nhận query orderIds=A,B và trả { orderId: mãBồiThường };
 *  đổi sang mảng [{ orderId, compensationCode }] để hiển thị */
export async function cancelManyByStaff(orderIds, reason) {
  const codes = await http.put(base + '/bulk-cancel', null, { params: { orderIds: orderIds.join(','), reason } });
  return Object.entries(codes).map(([orderId, compensationCode]) => ({ orderId, compensationCode }));
}

/** Xác nhận chuyển khoản theo sao kê khi webhook lỗi.
 *  body: { bankReference, accountNumber, amountIn, transferContent, transactionDate: 'YYYY-MM-DDTHH:mm:ss' } */
export const confirmManualPayment = (id, body) => http.post(path(id) + '/payment/manual', body);
