// Công thức tính tiền theo mục "g. Công thức tính" của LAVEN_PhanTichThietKe_v2.
// Khi nối backend, các con số này do backend tính; React chỉ hiển thị.
// Ở giai đoạn giao diện, ta tính tạm bằng cùng công thức để màn hình có số liệu đúng.

/** salePrice = ceilDiv((originalPrice + packagingCost) × 10, 7000) × 1000 */
export function calcSalePrice(originalPrice, packagingCost) {
  return Math.ceil(((originalPrice + packagingCost) * 10) / 7000) * 1000;
}

/** Mức giảm của 1 khuyến mãi PRODUCT trên salePrice */
export function productDiscount(promo, salePrice) {
  if (promo.discountType === 'PERCENT') {
    let d = Math.floor((salePrice * promo.discountValue) / 100);
    if (promo.maxDiscountValue > 0) d = Math.min(d, promo.maxDiscountValue);
    return d;
  }
  return Math.min(promo.discountValue, salePrice);
}

/** orderDiscount trên productTotal */
export function orderDiscountOf(promo, productTotal) {
  if (!promo) return 0;
  if (promo.discountType === 'PERCENT') {
    let d = Math.floor((productTotal * promo.discountValue) / 100);
    if (promo.maxDiscountValue > 0) d = Math.min(d, promo.maxDiscountValue);
    return d;
  }
  return Math.min(promo.discountValue, productTotal);
}

/** shippingDiscount trên shippingFee, không vượt shippingFee */
export function shippingDiscountOf(promo, shippingFee) {
  if (!promo) return 0;
  let d;
  if (promo.discountType === 'PERCENT') {
    d = Math.floor((shippingFee * promo.discountValue) / 100);
    if (promo.maxDiscountValue > 0) d = Math.min(d, promo.maxDiscountValue);
  } else {
    d = promo.discountValue;
  }
  return Math.min(d, shippingFee);
}

export const ceil1000 = (x) => Math.ceil(x / 1000) * 1000;

/** Tiền hoàn cho phiếu trả CUSTOMER_RETURN (không phải NOT_RECEIVED) */
export function calcRefund(order, details, returnQtyByKey) {
  const giaTriTra = details.reduce((s, d) => s + (returnQtyByKey[d.key] || 0) * d.unitPrice, 0);
  const giamDonPhanBo = order.productTotal ? Math.floor((order.orderDiscount * giaTriTra) / order.productTotal) : 0;
  const allReturned = details.every((d) => (returnQtyByKey[d.key] || 0) === d.quantity);
  let refund = giaTriTra - giamDonPhanBo;
  if (allReturned) refund += order.shippingFee - order.shippingDiscount;
  return { giaTriTra, giamDonPhanBo, allReturned, refund };
}
