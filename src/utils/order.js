// Điều kiện nghiệp vụ của đơn hàng, dùng chung cho trang khách và trang nhân viên.
// Theo tài liệu LAVEN v3: quy trình 9–12 và bảng chuyển trạng thái phần e.
import { addDays } from './format.js';

/** Backend trả món phẳng (productDisplayName, size, colorName…) → dạng các trang đang hiển thị */
export const toDetails = (items = []) => items.map((item) => ({
  ...item,
  key: `${item.variantId}|${item.colorId}`,
  product: { productId: item.productId, displayName: item.productDisplayName ?? item.productName, imageUrl: item.imageUrl },
  variant: { size: item.variantSize ?? item.size },
  color: { name: item.colorName },
}));

/** Ô chọn ngày (YYYY-MM-DD) → khoảng LocalDateTime cho bộ lọc createdFrom / createdTo của backend */
export const dayRange = (from, to) => ({
  createdFrom: from ? from + 'T00:00:00' : undefined,
  createdTo: to ? to + 'T23:59:59' : undefined,
});

/** Khách / nhân viên hủy khi đơn PENDING và không đang chờ đối soát chuyển khoản */
export const canCancel = (o) => o.orderStatus === 'PENDING' && o.paymentStatus !== 'WAITING';

/** Đơn chuyển khoản còn chờ thanh toán → khách mở trang VietQR */
export const canViewPayment = (o) => o.orderStatus === 'PENDING' && o.paymentMethod === 'BANK_TRANSFER'
  && ['PENDING', 'FAILED', 'WAITING'].includes(o.paymentStatus);

/** Hạn yêu cầu trả hàng: 7 ngày kể từ khi đơn hoàn thành */
export const returnDeadline = (o) => (o.completedAt ? addDays(o.completedAt, 7) : null);

export const canRequestReturn = (o) => o.orderStatus === 'COMPLETED' && !o.returnRecord && returnDeadline(o) > new Date();

/** Hủy đơn hoàn totalAmount; giao thất bại / trả hàng hoàn refundAmount của phiếu */
export const refundAmountOf = (o) => (o.orderStatus === 'CANCELLED' ? o.totalAmount : o.returnRecord?.refundAmount ?? 0);

/** Các thao tác nhân viên được làm với đơn ở trạng thái hiện tại */
export function staffOrderActions(o) {
  const status = o.orderStatus;
  const payment = o.paymentStatus;
  const bank = o.paymentMethod === 'BANK_TRANSFER';
  const actions = [];
  if (status === 'PENDING' && (!bank || payment === 'PAID')) actions.push('confirm');
  if (status === 'PENDING' && bank && ['PENDING', 'WAITING', 'FAILED'].includes(payment)) actions.push('manualPayment');
  // Đơn chuyển khoản chỉ thành Đã thanh toán qua SePay hoặc xác nhận thủ công (có đối soát sao kê)
  if (payment === 'WAITING') actions.push('failed');
  // Use case 2.4.2: nút Hủy hiện với mọi đơn chờ xác nhận; đơn đang chờ xác nhận chuyển khoản
  // thì bấm vào sẽ báo "Đơn hàng đang chờ xác nhận thanh toán, không thể hủy" (luồng 2.1)
  if (status === 'PENDING') actions.push('cancel');
  if (status === 'CONFIRMED') actions.push('ship');
  if (status === 'SHIPPING') actions.push('deliver', 'deliveryFailed');
  if (status === 'DELIVERED' && !bank && payment === 'PENDING') actions.push('paid');
  if (status === 'DELIVERED' && payment === 'PAID') actions.push('complete');
  if (payment === 'REFUND_PENDING') actions.push('refund');
  return actions;
}
