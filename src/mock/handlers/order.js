// Nhóm API Đơn hàng – Khách (phần TV3): UC09–UC14
import { db, save, fail, genId, byId, lineInfo, orderView, stockOf, requireRole } from '../store.js';
import { currentUser } from '../session.js';
import { orderDiscountOf, shippingDiscountOf, calcRefund } from '../../utils/pricing.js';
import { nowStr, todayStr, addDays, toDate } from '../../utils/format.js';

// ---------------- Khuyến mãi (gọi lại logic PromotionService) ----------------
function usageCount(promoId) {
  return db.orders.filter((o) => o.orderPromotionId === promoId || o.shippingPromotionId === promoId).length;
}
function usedBy(promoId, userId) {
  return db.orders.some((o) => o.customerId === userId && (o.orderPromotionId === promoId || o.shippingPromotionId === promoId));
}

/** Quy trình 7 bước 3 – trả về null nếu hợp lệ, hoặc câu lỗi */
function checkCode(p, applyType, productTotal, userId) {
  const today = todayStr();
  if (!p || p.code === 'KM00000000') return 'Mã giảm giá không tồn tại';
  if (p.applyType !== applyType) return applyType === 'ORDER' ? 'Mã này không phải mã giảm đơn hàng' : 'Mã này không phải mã giảm phí vận chuyển';
  if (!p.status) return 'Mã giảm giá đã hết lượt hoặc ngừng áp dụng';
  if (p.startDate > today || p.endDate < today) return 'Mã giảm giá chưa đến hạn hoặc đã hết hạn';
  if (productTotal < (p.minOrderValue || 0)) return `Đơn tối thiểu ${p.minOrderValue.toLocaleString('vi-VN')}đ để dùng mã`;
  if (p.customerId && p.customerId !== userId) return 'Mã giảm giá không áp dụng cho tài khoản này';
  if (usedBy(p.promotionId, userId)) return 'Bạn đã sử dụng mã này';
  if (p.maxOrderUsage && usageCount(p.promotionId) >= p.maxOrderUsage) return 'Mã giảm giá đã hết lượt';
  return null;
}
const findCode = (code) => db.promotions.find((p) => p.code && p.code.toUpperCase() === code.trim().toUpperCase());

function validCodes(applyType, productTotal, userId) {
  return db.promotions.filter((p) => p.code && !p.manualEntryOnly && !checkCode(p, applyType, productTotal, userId));
}

// ---------------- Tính tiền đơn ----------------
function buildLines(items) {
  return items.map((it) => {
    const info = lineInfo(it.variantId, it.colorId);
    if (!info) fail(404, 'Sản phẩm trong đơn không tồn tại');
    return { ...it, ...info, unitPrice: info.product.finalPrice, subtotal: info.product.finalPrice * it.quantity, promotion: info.product.bestPromotion };
  });
}

function compute(lines, city, orderPromo, shipPromo) {
  const productTotal = lines.reduce((s, l) => s + l.subtotal, 0);
  const ship = db.shipCosts.find((c) => c.city === city);
  const shippingFee = ship ? ship.priceShip : 0;
  const orderDiscount = orderDiscountOf(orderPromo, productTotal);
  const shippingDiscount = shippingDiscountOf(shipPromo, shippingFee);
  const discountAmount = orderDiscount + shippingDiscount;
  return { productTotal, shippingFee, orderDiscount, shippingDiscount, discountAmount, totalAmount: productTotal + shippingFee - discountAmount };
}

/**
 * POST /api/customer/orders/preview
 * body: { items:[{variantId,colorId,quantity}], receiverCity, orderCode, shippingCode }
 * Trả số tiền + gợi ý mã tốt nhất (quyết định 12 của nhóm: hệ thống GỢI Ý, khách đổi/bỏ được)
 */
export async function previewOrder({ items, receiverCity, orderCode, shippingCode }) {
  const me = currentUser();
  requireRole(me, 'CUSTOMER');
  const lines = buildLines(items);
  const base = compute(lines, receiverCity, null, null);
  const errors = {};
  let orderPromo = null, shipPromo = null;
  if (orderCode) {
    const p = findCode(orderCode);
    const e = checkCode(p, 'ORDER', base.productTotal, me.userId);
    if (e) errors.orderCode = e; else orderPromo = p;
  }
  if (shippingCode) {
    const p = findCode(shippingCode);
    const e = checkCode(p, 'SHIPPING', base.productTotal, me.userId);
    if (e) errors.shippingCode = e; else shipPromo = p;
  }
  const best = (type, fn) => validCodes(type, base.productTotal, me.userId)
    .map((p) => ({ p, d: fn(p) })).sort((a, b) => b.d - a.d)[0]?.p || null;
  return {
    lines,
    ...compute(lines, receiverCity, orderPromo, shipPromo),
    orderPromotion: orderPromo,
    shippingPromotion: shipPromo,
    errors,
    suggestions: {
      order: best('ORDER', (p) => orderDiscountOf(p, base.productTotal)),
      shipping: best('SHIPPING', (p) => shippingDiscountOf(p, base.shippingFee)),
    },
    availableCodes: {
      order: validCodes('ORDER', base.productTotal, me.userId),
      shipping: validCodes('SHIPPING', base.productTotal, me.userId),
    },
  };
}

/** POST /api/customer/orders  – quy trình 7 */
export async function createOrder(req) {
  const me = currentUser();
  requireRole(me, 'CUSTOMER');
  const user = byId.user(me.userId);
  if (user.pendingLock) fail(403, 'Tài khoản đang chờ khóa, không thể đặt đơn mới');
  const r = req.receiver;
  if (!r.receiverName?.trim() || !/^0\d{9}$/.test(r.receiverPhone || '') || !r.receiverAddressLine?.trim() || !r.receiverWard?.trim())
    fail(400, 'Vui lòng nhập đầy đủ và đúng thông tin người nhận');
  if (!db.shipCosts.some((c) => c.city === r.receiverCity)) fail(400, 'Tỉnh/thành phố không nằm trong khu vực giao hàng');

  const pv = await previewOrder({ items: req.items, receiverCity: r.receiverCity, orderCode: req.orderCode, shippingCode: req.shippingCode });
  if (pv.errors.orderCode || pv.errors.shippingCode) fail(400, pv.errors.orderCode || pv.errors.shippingCode);
  for (const l of pv.lines) {
    if (!l.product.status) fail(400, `${l.product.displayName} đã ngừng bán`);
    if (l.quantity > l.stock) fail(400, `${l.product.displayName} (${l.variant.size}, ${l.color.name}) chỉ còn ${l.stock}`);
    if (l.quantity > (l.product.maxQuantityPerOrder || 5)) fail(400, `Vượt số lượng tối đa mỗi đơn của ${l.product.displayName}`);
  }
  const orderId = genId('ORD');
  const order = {
    orderId, customerId: me.userId, ...r,
    productTotal: pv.productTotal, shippingFee: pv.shippingFee,
    orderPromotionId: pv.orderPromotion?.promotionId || null, orderDiscount: pv.orderDiscount,
    shippingPromotionId: pv.shippingPromotion?.promotionId || null, shippingDiscount: pv.shippingDiscount,
    discountAmount: pv.discountAmount, totalAmount: pv.totalAmount, note: req.note || null,
    orderStatus: 'PENDING', paymentMethod: req.paymentMethod, paymentStatus: 'PENDING',
    paidAt: null, refundedAt: null, confirmedBy: null, confirmedAt: null, trackingCode: null,
    shippingAt: null, deliveredAt: null, completedAt: null, finalizedAt: null, createdAt: nowStr(),
  };
  db.orders.unshift(order);
  for (const l of pv.lines) {
    db.orderDetails.push({ orderId, variantId: l.variantId, colorId: l.colorId, quantity: l.quantity, unitPrice: l.unitPrice, promotionId: l.promotion?.promotionId || null, subtotal: l.subtotal });
    stockOf(l.variantId, l.colorId).stock -= l.quantity;   // trừ kho ngay khi PENDING
  }
  // markUsed: mã đạt maxOrderUsage thì tắt
  [pv.orderPromotion, pv.shippingPromotion].forEach((p) => {
    if (p?.maxOrderUsage && usageCount(p.promotionId) >= p.maxOrderUsage) p.status = false;
  });
  // xóa các món đã đặt khỏi giỏ
  const keys = req.items.map((i) => `${i.variantId}|${i.colorId}`);
  db.carts[me.userId] = (db.carts[me.userId] || []).filter((i) => !keys.includes(`${i.variantId}|${i.colorId}`));
  save();
  return orderView(order);
}

/** GET /api/customer/orders */
export async function getMyOrders() {
  const me = currentUser();
  requireRole(me, 'CUSTOMER');
  return db.orders.filter((o) => o.customerId === me.userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(orderView);
}

export async function getMyOrder(orderId) {
  const me = currentUser();
  requireRole(me, 'CUSTOMER');
  const o = byId.order(orderId);
  if (!o || o.customerId !== me.userId) fail(404, 'Không tìm thấy đơn hàng');
  return orderView(o);
}

/** POST /api/customer/orders/{id}/cancel  body: { reason } – quy trình 10 */
export async function cancelOrder(orderId, reason) {
  const me = currentUser();
  const o = byId.order(orderId);
  if (!o || o.customerId !== me.userId) fail(404, 'Không tìm thấy đơn hàng');
  if (!reason?.trim()) fail(400, 'Vui lòng nhập lý do hủy');
  if (o.orderStatus !== 'PENDING') fail(409, 'Chỉ hủy được đơn đang chờ xác nhận');
  if (o.paymentStatus === 'WAITING') fail(409, 'Đơn đang chờ đối soát thanh toán, vui lòng đợi nhân viên kiểm tra');
  doCancel(o, reason.trim(), me.userId);
  save();
  return orderView(o);
}

/** Dùng chung cho khách và nhân viên hủy */
export function doCancel(o, reason, byUserId) {
  o.orderStatus = 'CANCELLED';
  db.orderDetails.filter((d) => d.orderId === o.orderId).forEach((d) => { stockOf(d.variantId, d.colorId).stock += d.quantity; });
  if (o.paymentStatus === 'PAID') o.paymentStatus = 'REFUND_PENDING';
  const c = { orderId: o.orderId, reason, cancelledBy: byUserId, cancelledAt: nowStr(), compensationPromotionId: null };
  db.cancellations.push(c);
  return c;
}

/** GET /api/customer/orders/{id}/payment-qr */
export async function getPaymentQr(orderId) {
  const o = byId.order(orderId);
  if (!o) fail(404, 'Không tìm thấy đơn hàng');
  // Backend thật trả link VietQR: https://img.vietqr.io/image/{BANK}-{ACC}-compact2.png?amount=&addInfo=
  return { orderId: o.orderId, bankId: 'MB', bankName: 'MB Bank', bankAccount: '0000 0000 0000', accountName: 'CONG TY LAVEN', amount: o.totalAmount, transferContent: o.orderId, qrCodeUrl: null, paymentStatus: o.paymentStatus };
}

/** POST /api/customer/orders/{id}/payment-notify  – PENDING/FAILED → WAITING */
export async function notifyPayment(orderId) {
  const o = byId.order(orderId);
  if (o.paymentMethod !== 'BANK_TRANSFER' || o.orderStatus !== 'PENDING') fail(409, 'Đơn không ở trạng thái chờ chuyển khoản');
  if (!['PENDING', 'FAILED'].includes(o.paymentStatus)) fail(409, 'Đơn đã được báo chuyển khoản');
  o.paymentStatus = 'WAITING';
  save();
  return orderView(o);
}

/** Điều kiện tạo phiếu trả (quy trình 12 bước 1) */
export function returnEligibility(o) {
  if (o.orderStatus !== 'COMPLETED') return { ok: false, reason: 'Chỉ yêu cầu trả hàng cho đơn đã hoàn thành' };
  if (db.returnRecords.some((r) => r.orderId === o.orderId)) return { ok: false, reason: 'Đơn đã có yêu cầu trả hàng (mỗi đơn chỉ 1 lần)' };
  const deadline = addDays(o.completedAt, 7);
  if (deadline < new Date()) return { ok: false, reason: 'Đã quá 7 ngày kể từ khi đơn hoàn thành', deadline };
  return { ok: true, deadline };
}

/** POST /api/customer/orders/{id}/return  (multipart: video, ảnh) */
export async function createReturn(orderId, data) {
  const me = currentUser();
  const o = byId.order(orderId);
  if (!o || o.customerId !== me.userId) fail(404, 'Không tìm thấy đơn hàng');
  const el = returnEligibility(o);
  if (!el.ok) fail(409, el.reason);
  const view = orderView(o);
  const notReceived = data.returnReason === 'NOT_RECEIVED';
  const qty = notReceived ? Object.fromEntries(view.details.map((d) => [d.key, d.quantity])) : data.quantities;
  const total = Object.values(qty).reduce((s, n) => s + (n || 0), 0);
  if (!data.returnReason) fail(400, 'Vui lòng chọn lý do trả hàng');
  if (total === 0) fail(400, 'Vui lòng chọn ít nhất 1 sản phẩm để trả');
  if (!notReceived) {
    if (!data.note?.trim()) fail(400, 'Vui lòng mô tả lỗi sản phẩm');
    if (!data.video) fail(400, 'Vui lòng tải video quay quá trình kiểm hàng');
    if (data.video.size >= 100 * 1024 * 1024) fail(400, 'Video phải nhỏ hơn 100MB');
  }
  if (o.paymentMethod === 'COD' && (!data.refundBankName || !data.refundAccountNumber || !data.refundAccountName))
    fail(400, 'Đơn COD cần nhập thông tin tài khoản nhận hoàn tiền');
  const ship = db.shipCosts.find((c) => c.city === o.receiverCity);
  const refundAmount = notReceived ? o.totalAmount : calcRefund(o, view.details, qty).refund;
  db.returnRecords.push({
    orderId, returnType: 'CUSTOMER_RETURN', returnReason: data.returnReason, note: data.note || null,
    status: 'REQUESTED', rejectionReason: null, returnShippingCost: notReceived ? 0 : ship?.priceShip || 0,
    refundAmount, refundBankName: data.refundBankName || null, refundAccountNumber: data.refundAccountNumber || null,
    refundAccountName: data.refundAccountName || null, createdAt: nowStr(), approvedAt: null, receivedAt: null, receivedBy: null,
  });
  view.details.forEach((d) => {
    if (qty[d.key] > 0) db.returnItems.push({ orderId, variantId: d.variantId, colorId: d.colorId, quantity: qty[d.key], damagedQuantity: 0, inspectionNote: null, receivedVariantId: null, receivedColorId: null });
  });
  if (data.video) db.returnEvidences.push({ orderId, type: 'VIDEO', name: data.video.name, url: '#' });
  (data.images || []).forEach((f) => db.returnEvidences.push({ orderId, type: 'IMAGE', name: f.name, url: '#' }));
  save();
  return orderView(o);
}

/** GET /api/customer/promotions – mã công khai còn dùng được + mã riêng (bồi thường) */
export async function getMyPromotions() {
  const me = currentUser();
  requireRole(me, 'CUSTOMER');
  const today = todayStr();
  return db.promotions
    .filter((p) => p.code && !p.manualEntryOnly && p.code !== 'KM00000000' && p.applyType !== 'PRODUCT')
    .filter((p) => p.customerId === me.userId || (!p.customerId && p.status && p.endDate >= today))
    .map((p) => ({
      ...p,
      used: usedBy(p.promotionId, me.userId),
      expired: p.endDate < today,
      notStarted: p.startDate > today,
      isPrivate: !!p.customerId,
    }))
    .sort((a, b) => Number(b.isPrivate) - Number(a.isPrivate) || a.endDate.localeCompare(b.endDate));
}

export { toDate };
