// Giả lập Dashboard + Thống kê (UC31, quy trình 17) – /api/staff/dashboard, /api/staff/statistics/...
// Doanh thu chỉ tính đơn đã CHỐT SỔ (finalizedAt) = totalAmount − tiền đã hoàn.
import { db, byId, requireRole } from '../store.js';
import { currentUser } from '../session.js';
import { calcSalePrice } from '../../utils/pricing.js';
import { todayStr, addDays } from '../../utils/format.js';

const staff = () => requireRole(currentUser(), 'STAFF', 'ADMIN');
const sum = (arr, fn) => arr.reduce((s, x) => s + (fn(x) || 0), 0);
const day = (s) => (s ? String(s).slice(0, 10) : '');
const inRange = (s, from, to) => !!s && day(s) >= from && day(s) <= to;
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Mặc định: 6 tháng gần nhất */
function range(q = {}) {
  const now = new Date();
  const to = q.to || todayStr();
  const from = q.from || ymd(new Date(now.getFullYear(), now.getMonth() - 5, 1));
  return from <= to ? { from, to } : { from: to, to: from };
}

// ---------- Dùng chung ----------
function refundDone(o) {
  const r = db.returnRecords.find((x) => x.orderId === o.orderId);
  if (!r) return 0;
  if (r.status === 'RECEIVED' || (r.returnReason === 'NOT_RECEIVED' && r.status === 'APPROVED')) return r.refundAmount || 0;
  return 0;
}
/** Số lượng đã trả về (phiếu RECEIVED) của 1 dòng đơn */
function returnedQty(orderId, variantId, colorId) {
  const r = db.returnRecords.find((x) => x.orderId === orderId);
  if (!r || r.status !== 'RECEIVED') return 0;
  return db.returnItems.find((i) => i.orderId === orderId && i.variantId === variantId && i.colorId === colorId)?.quantity || 0;
}
function detailsOf(orderIds) {
  const set = new Set(orderIds);
  return db.orderDetails.filter((d) => set.has(d.orderId));
}
function productInfo(productId) {
  const p = byId.product(productId);
  const c = p && byId.category(p.categoryId);
  return {
    p, c,
    salePrice: p ? calcSalePrice(p.originalPrice, c?.packagingCost ?? 0) : 0,
  };
}
/** Sản phẩm rút gọn đủ để hiển thị tên + ảnh */
function lightProduct(productId, colorId) {
  const { p, c } = productInfo(productId);
  if (!p) return null;
  const firstColor = colorId || db.colorStocks.find((s) => byId.variant(s.variantId)?.productId === productId)?.colorId;
  return {
    productId, productName: p.productName, brand: p.brand, status: p.status,
    categoryId: p.categoryId, categoryName: c?.categoryName,
    displayName: `${c?.categoryName ?? ''} ${p.brand} ${p.productName}`.trim(),
    colors: firstColor ? [{ colorId: firstColor }] : [],
  };
}

/** Chia mốc thời gian: ≤ 62 ngày → theo ngày, còn lại → theo tháng */
function buckets(from, to) {
  const days = Math.round((new Date(to) - new Date(from)) / 86400000) + 1;
  const out = [];
  if (days <= 62) {
    for (let d = new Date(from + 'T00:00:00'); ymd(d) <= to; d = addDays(d, 1)) {
      const k = ymd(d);
      out.push({ key: k, label: `${k.slice(8)}/${k.slice(5, 7)}` });
    }
    return { unit: 'day', list: out, keyOf: (s) => day(s) };
  }
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  for (let y = fy, m = fm; y < ty || (y === ty && m <= tm); m === 12 ? (y++, m = 1) : m++) {
    const k = `${y}-${String(m).padStart(2, '0')}`;
    out.push({ key: k, label: `T${m}/${String(y).slice(2)}` });
  }
  return { unit: 'month', list: out, keyOf: (s) => day(s).slice(0, 7) };
}

// ======================= DASHBOARD =======================
/** GET /api/staff/dashboard – tổng quan: việc cần làm, hôm nay, đơn mới, cảnh báo kho */
export async function getDashboard() {
  staff();
  const today = todayStr();
  const month = today.slice(0, 7);
  const active = db.orders.filter((o) => o.orderStatus !== 'CANCELLED');
  const customers = db.users ? db.users.filter((u) => u.role === 'CUSTOMER') : [];
  const todayCustomers = customers.filter((u) => u.createdAt ? day(u.createdAt) === today
    : u.userId.startsWith(`USR${today.replaceAll('-', '')}`));
  const todayOrders = active.filter((o) => day(o.createdAt) === today);
  const yesterday = ymd(addDays(new Date(`${today}T00:00:00`), -1));
  const todayAmount = sum(todayOrders, (order) => order.totalAmount);
  const yesterdayAmount = sum(active.filter((order) => day(order.createdAt) === yesterday), (order) => order.totalAmount);
  const finalizedMonth = db.orders.filter((o) => day(o.finalizedAt).startsWith(month));

  const now = new Date();
  const revenue = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const m = ymd(d).slice(0, 7);
    const os = db.orders.filter((o) => day(o.finalizedAt).startsWith(m));
    revenue.push({ key: m, label: `T${d.getMonth() + 1}`, revenue: sum(os, (o) => o.totalAmount - refundDone(o)), orders: os.length });
  }

  const byStatus = {};
  db.orders.forEach((o) => { byStatus[o.orderStatus] = (byStatus[o.orderStatus] || 0) + 1; });

  const lowStock = db.colorStocks
    .map((s) => ({ s, v: byId.variant(s.variantId) }))
    .filter(({ s, v }) => {
      const product = v && byId.product(v.productId);
      return s.stock <= 5 && product?.status && byId.category(product.categoryId)?.status;
    })
    .sort((a, b) => a.s.stock - b.s.stock);

  return {
    todo: {
      pending: db.orders.filter((o) => o.orderStatus === 'PENDING').length,
      waitingPay: db.orders.filter((o) => o.paymentStatus === 'WAITING').length,
      toShip: db.orders.filter((o) => o.orderStatus === 'CONFIRMED').length,
      refundPending: db.orders.filter((o) => o.paymentStatus === 'REFUND_PENDING').length,
      returnRequested: db.returnRecords.filter((r) => r.status === 'REQUESTED').length,
      returnInTransit: db.returnRecords.filter((r) => r.status === 'IN_TRANSIT').length,
    },
    today: { orders: todayOrders.length, amount: todayAmount, customers: todayCustomers.length, revenueDelta: todayAmount - yesterdayAmount },
    month: { revenue: sum(finalizedMonth, (o) => o.totalAmount - refundDone(o)), orders: finalizedMonth.length },
    provisional: sum(db.orders.filter((o) => o.orderStatus === 'COMPLETED' && !o.finalizedAt), (o) => o.totalAmount),
    revenue,
    byStatus,
    totalOrders: db.orders.length,
    totalCustomers: customers.length,
    lowStockCount: lowStock.length,
    outOfStockCount: lowStock.filter(({ s }) => s.stock === 0).length,
    lowStock: lowStock.slice(0, 6).map(({ s, v }) => ({
      variantId: s.variantId, colorId: s.colorId, stock: s.stock, size: v.size,
      colorName: byId.color(s.colorId)?.name, product: lightProduct(v.productId, s.colorId),
    })),
    recentOrders: [...db.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8).map((o) => ({
      orderId: o.orderId, receiverName: o.receiverName, totalAmount: o.totalAmount, createdAt: o.createdAt,
      orderStatus: o.orderStatus, paymentStatus: o.paymentStatus, paymentMethod: o.paymentMethod,
      itemCount: sum(db.orderDetails.filter((d) => d.orderId === o.orderId), (d) => d.quantity),
    })),
  };
}

// ======================= THỐNG KÊ: DOANH THU =======================
/** GET /api/staff/statistics/revenue?from=&to= */
export async function getRevenueStats(q) {
  staff();
  const { from, to } = range(q);
  const calc = (f, t) => {
    const os = db.orders.filter((o) => inRange(o.finalizedAt, f, t));
    const gross = sum(os, (o) => o.totalAmount);
    const refunded = sum(os, refundDone);
    return { os, gross, refunded, revenue: gross - refunded };
  };
  const cur = calc(from, to);
  // Kỳ trước cùng độ dài để so sánh
  const len = Math.round((new Date(to) - new Date(from)) / 86400000) + 1;
  const prevTo = ymd(addDays(from + 'T00:00:00', -1));
  const prevFrom = ymd(addDays(from + 'T00:00:00', -len));
  const prev = calc(prevFrom, prevTo);

  const b = buckets(from, to);
  const map = Object.fromEntries(b.list.map((x) => [x.key, { ...x, revenue: 0, orders: 0, refunded: 0 }]));
  cur.os.forEach((o) => {
    const x = map[b.keyOf(o.finalizedAt)];
    if (!x) return;
    const r = refundDone(o);
    x.revenue += o.totalAmount - r; x.refunded += r; x.orders += 1;
  });

  const cats = {};
  detailsOf(cur.os.map((o) => o.orderId)).forEach((d) => {
    const v = byId.variant(d.variantId);
    const { c } = productInfo(v?.productId);
    const k = c?.categoryId || '—';
    cats[k] ||= { categoryId: k, categoryName: c?.categoryName || 'Khác', revenue: 0, qty: 0 };
    const back = returnedQty(d.orderId, d.variantId, d.colorId);
    cats[k].revenue += d.subtotal - back * d.unitPrice;
    cats[k].qty += d.quantity - back;
  });

  const pays = {};
  cur.os.forEach((o) => {
    pays[o.paymentMethod] ||= { method: o.paymentMethod, revenue: 0, orders: 0 };
    pays[o.paymentMethod].revenue += o.totalAmount - refundDone(o);
    pays[o.paymentMethod].orders += 1;
  });

  return {
    from, to, unit: b.unit,
    summary: {
      revenue: cur.revenue,
      gross: cur.gross,
      refunded: cur.refunded,
      orders: cur.os.length,
      avgOrderValue: cur.os.length ? Math.round(cur.revenue / cur.os.length) : 0,
      productTotal: sum(cur.os, (o) => o.productTotal),
      shippingFee: sum(cur.os, (o) => o.shippingFee),
      discount: sum(cur.os, (o) => o.discountAmount),
      provisional: sum(db.orders.filter((o) => o.orderStatus === 'COMPLETED' && !o.finalizedAt), (o) => o.totalAmount),
      prevRevenue: prev.revenue,
      prevOrders: prev.os.length,
      prevFrom, prevTo,
    },
    series: Object.values(map),
    byCategory: Object.values(cats).sort((a, b2) => b2.revenue - a.revenue),
    byPaymentMethod: Object.values(pays),
  };
}

// ======================= THỐNG KÊ: TỒN KHO =======================
/** GET /api/staff/statistics/inventory?threshold=5&category= */
export async function getInventoryStats(q = {}) {
  staff();
  const threshold = q.threshold === undefined || q.threshold === '' ? 5 : Number(q.threshold);
  const since = ymd(addDays(new Date(), -30));
  const recent = new Set(db.orders.filter((o) => o.orderStatus !== 'CANCELLED' && day(o.createdAt) >= since).map((o) => o.orderId));
  const sold30 = {};
  db.orderDetails.forEach((d) => { if (recent.has(d.orderId)) sold30[`${d.variantId}|${d.colorId}`] = (sold30[`${d.variantId}|${d.colorId}`] || 0) + d.quantity; });

  const rows = [];
  db.colorStocks.forEach((s) => {
    const v = byId.variant(s.variantId);
    const info = productInfo(v?.productId);
    if (!info.p || !info.p.status || !info.c?.status) return;
    if (q.category && info.p.categoryId !== q.category) return;
    rows.push({ s, v, ...info, sold: sold30[`${s.variantId}|${s.colorId}`] || 0 });
  });

  const cats = {};
  rows.forEach((r) => {
    const k = r.c.categoryId;
    cats[k] ||= { categoryId: k, categoryName: r.c.categoryName, units: 0, skus: 0, value: 0, low: 0 };
    cats[k].units += r.s.stock; cats[k].skus += 1; cats[k].value += r.s.stock * r.salePrice;
    if (r.s.stock <= threshold) cats[k].low += 1;
  });

  const low = rows.filter((r) => r.s.stock <= threshold)
    .sort((a, b) => a.s.stock - b.s.stock || b.sold - a.sold)
    .map((r) => ({
      variantId: r.s.variantId, colorId: r.s.colorId, stock: r.s.stock, size: r.v.size,
      colorName: byId.color(r.s.colorId)?.name, product: lightProduct(r.p.productId, r.s.colorId),
      sold30: r.sold,
      daysLeft: r.sold > 0 ? Math.floor(r.s.stock / (r.sold / 30)) : null, // ước tính số ngày còn bán được
    }));

  return {
    threshold,
    summary: {
      products: new Set(rows.map((r) => r.p.productId)).size,
      skus: rows.length,
      units: sum(rows, (r) => r.s.stock),
      stockValue: sum(rows, (r) => r.s.stock * r.salePrice),     // theo giá bán
      costValue: sum(rows, (r) => r.s.stock * r.p.originalPrice), // theo giá nhập
      outOfStock: rows.filter((r) => r.s.stock === 0).length,
      lowStock: rows.filter((r) => r.s.stock > 0 && r.s.stock <= threshold).length,
    },
    byCategory: Object.values(cats).sort((a, b) => b.value - a.value),
    lowStock: low,
  };
}

// ======================= THỐNG KÊ: BÁN CHẠY =======================
/** GET /api/staff/statistics/best-sellers?from=&to=&category=&limit=20 */
export async function getBestSellerStats(q = {}) {
  staff();
  const { from, to } = range(q);
  const limit = Number(q.limit) || 20;
  const os = db.orders.filter((o) => inRange(o.finalizedAt, from, to));
  const map = {};
  detailsOf(os.map((o) => o.orderId)).forEach((d) => {
    const v = byId.variant(d.variantId);
    const p = v && byId.product(v.productId);
    if (!p || (q.category && p.categoryId !== q.category)) return;
    const back = returnedQty(d.orderId, d.variantId, d.colorId);
    map[p.productId] ||= { productId: p.productId, qty: 0, revenue: 0, orders: new Set() };
    map[p.productId].qty += d.quantity - back;
    map[p.productId].revenue += d.subtotal - back * d.unitPrice;
    map[p.productId].orders.add(d.orderId);
  });
  const all = Object.values(map).filter((x) => x.qty > 0).sort((a, b) => b.qty - a.qty || b.revenue - a.revenue);
  const stockOfProduct = (pid) => sum(db.colorStocks.filter((s) => byId.variant(s.variantId)?.productId === pid), (s) => s.stock);
  return {
    from, to,
    totalQty: sum(all, (x) => x.qty),
    totalRevenue: sum(all, (x) => x.revenue),
    productCount: all.length,
    items: all.slice(0, limit).map((x) => ({
      product: lightProduct(x.productId), qty: x.qty, revenue: x.revenue, orders: x.orders.size, stock: stockOfProduct(x.productId),
    })),
  };
}

// ======================= THỐNG KÊ: KHUYẾN MÃI =======================
/** GET /api/staff/statistics/promotions?from=&to=  (theo ngày tạo đơn, bỏ đơn đã hủy) */
export async function getPromotionStats(q = {}) {
  staff();
  const { from, to } = range(q);
  const os = db.orders.filter((o) => o.orderStatus !== 'CANCELLED' && inRange(o.createdAt, from, to));
  const stat = {};
  const hit = (id, orderId, discount, revenue) => {
    stat[id] ||= { orders: new Set(), discount: 0, revenue: 0 };
    stat[id].orders.add(orderId); stat[id].discount += discount; stat[id].revenue += revenue;
  };
  os.forEach((o) => {
    if (o.orderPromotionId) hit(o.orderPromotionId, o.orderId, o.orderDiscount || 0, o.totalAmount);
    if (o.shippingPromotionId) hit(o.shippingPromotionId, o.orderId, o.shippingDiscount || 0, o.totalAmount);
  });
  detailsOf(os.map((o) => o.orderId)).forEach((d) => {
    if (!d.promotionId) return;
    const { salePrice } = productInfo(byId.variant(d.variantId)?.productId);
    hit(d.promotionId, d.orderId, Math.max(0, salePrice - d.unitPrice) * d.quantity, d.subtotal);
  });

  const items = db.promotions
    .filter((p) => p.code !== 'KM00000000' && (stat[p.promotionId] || (p.startDate <= to && p.endDate >= from && !p.customerId)))
    .map((p) => ({
      promotionId: p.promotionId, name: p.name, code: p.code, applyType: p.applyType,
      discountType: p.discountType, discountValue: p.discountValue, maxDiscountValue: p.maxDiscountValue,
      startDate: p.startDate, endDate: p.endDate, status: p.status, isCompensation: !!p.customerId,
      uses: stat[p.promotionId]?.orders.size || 0,
      discountTotal: stat[p.promotionId]?.discount || 0,
      revenue: stat[p.promotionId]?.revenue || 0,
    }))
    .sort((a, b) => b.discountTotal - a.discountTotal || b.uses - a.uses);

  const byType = { PRODUCT: 0, ORDER: 0, SHIPPING: 0 };
  items.forEach((i) => { byType[i.applyType] += i.discountTotal; });
  const ordersWithPromo = new Set(Object.values(stat).flatMap((s) => [...s.orders])).size;
  const comp = db.promotions.filter((p) => p.customerId && inRange(p.startDate, from, to));
  const today = todayStr();

  return {
    from, to,
    summary: {
      totalDiscount: byType.PRODUCT + byType.ORDER + byType.SHIPPING,
      byType,
      orders: os.length,
      ordersWithPromo,
      activeNow: db.promotions.filter((p) => p.status && !p.customerId && p.code !== 'KM00000000' && p.startDate <= today && p.endDate >= today).length,
      compensationIssued: comp.length,
      compensationUsed: comp.filter((p) => db.orders.some((o) => o.orderPromotionId === p.promotionId)).length,
    },
    items,
  };
}
