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

export function getDashboardSales({ period = 'MONTH' } = {}) {
  staff();
  const to = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const from = period === 'MONTH' ? to.slice(0, 7) + '-01'
    : ymd(addDays(new Date(to + 'T00:00:00'), period === 'DAYS_7' ? -6 : -29));
  const orders = db.orders.filter((order) => ['COMPLETED', 'RETURNED'].includes(order.orderStatus)
    && inRange(order.finalizedAt, from, to));
  const products = new Map();
  const categories = new Map();
  let netRevenue = 0;
  for (const order of orders) {
    const record = db.returnRecords.find((r) => r.orderId === order.orderId);
    const returned = countedReturn(record);
    const refund = returned ? record.refundAmount ?? 0 : 0;
    netRevenue += order.totalAmount - refund;
    const retained = new Map();
    for (const line of detailsOf([order.orderId])) {
      const quantity = returned ? (record.returnReason === 'NOT_RECEIVED' ? line.quantity
        : returnedQty(order.orderId, line.variantId, line.colorId)) : 0;
      const kept = Math.max(0, line.quantity - quantity);
      const product = byId.product(byId.variant(line.variantId)?.productId);
      const category = product && byId.category(product.categoryId);
      if (!kept || !category) continue;
      const { productId, productName } = product;
      const { categoryId, categoryName } = category;
      if (!products.has(productId)) {
        const pictures = db.productImages.filter((image) => image.productId === productId);
        const cover = pictures.find((image) => image.productImageId === product.coverImageId) ?? pictures[0];
        products.set(productId, { productId, productName, categoryName, imageUrl: cover?.imageUrl, netQuantity: 0 });
      }
      products.get(productId).netQuantity += kept;
      const gross = (retained.get(categoryId)?.gross ?? 0) + kept * line.unitPrice;
      retained.set(categoryId, { categoryId, categoryName, gross });
    }
    const gross = sum([...retained.values()], (category) => category.gross);
    if (!gross) continue;
    const merchandise = Math.max(0, order.productTotal - (order.orderDiscount ?? 0) - refund);
    let cumulative = 0;
    let allocated = 0;
    for (const categoryId of [...retained.keys()].sort()) {
      const { categoryName, gross: categoryGross } = retained.get(categoryId);
      cumulative += categoryGross;
      const through = Math.floor(merchandise * cumulative / gross);
      categories.set(categoryId, { categoryId, categoryName, netRevenue: (categories.get(categoryId)?.netRevenue ?? 0) + through - allocated });
      allocated = through;
    }
  }
  return {
    from, to, netRevenue, orderCount: orders.length,
    averageOrderValue: orders.length ? Math.round(netRevenue / orders.length) : null,
    bestSellers: [...products.values()].sort((a, b) => b.netQuantity - a.netQuantity
      || a.productName.localeCompare(b.productName, 'vi', { sensitivity: 'accent' })
      || a.productId.localeCompare(b.productId)).slice(0, 5),
    categories: [...categories.values()].filter((category) => category.netRevenue > 0)
      .sort((a, b) => b.netRevenue - a.netRevenue || a.categoryId.localeCompare(b.categoryId)),
  };
}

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

function estimateProfit(orders, revenue) {
  if (!orders.length) return null;
  let profit = revenue;
  for (const order of orders) {
    const lines = detailsOf([order.orderId]);
    if (!lines.length || !Number.isFinite(order.shippingFee)) return null;
    const record = db.returnRecords.find((r) => r.orderId === order.orderId
      && r.returnType === 'CUSTOMER_RETURN' && r.status === 'RECEIVED');
    const returnFee = record ? record.returnShippingCost : 0;
    if (!Number.isFinite(returnFee)) return null;
    profit -= order.shippingFee + returnFee;

    for (const line of lines) {
      const variant = byId.variant(line.variantId);
      const product = byId.product(variant?.productId);
      const cost = variant?.originalPrice ?? product?.originalPrice;
      const packaging = byId.category(product?.categoryId)?.packagingCost;
      if (![line.quantity, cost, packaging].every(Number.isFinite)) return null;
      const returned = record && db.returnItems.find((item) => item.orderId === order.orderId
        && item.variantId === line.variantId && item.colorId === line.colorId);

      let recovered = 0;
      if (returned && record.returnReason === 'WRONG_ITEM') {
        recovered = returned.quantity;
        const damaged = returned.damagedQuantity ?? 0;
        if (damaged > 0) {
          const wrongVariant = byId.variant(returned.receivedVariantId);
          const wrongCost = wrongVariant?.originalPrice ?? byId.product(wrongVariant?.productId)?.originalPrice;
          if (!Number.isFinite(wrongCost)) return null;
          profit -= damaged * wrongCost;
        }
      } else if (returned && !['MANUFACTURER_DEFECT', 'NOT_RECEIVED'].includes(record.returnReason)) {
        recovered = returned.quantity - (returned.damagedQuantity ?? 0);
      }
      profit -= (line.quantity * packaging) + (Math.max(0, line.quantity - recovered) * cost);
    }
  }
  return profit;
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
  const finalizedMonth = db.orders.filter((o) => day(o.finalizedAt).startsWith(month)
    && ['COMPLETED', 'RETURNED'].includes(o.orderStatus));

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

  const monthRevenue = sum(finalizedMonth, (o) => o.totalAmount - refundDone(o));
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
    month: { revenue: monthRevenue, orders: finalizedMonth.length,
      estimatedProfit: estimateProfit(finalizedMonth, monthRevenue) },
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

// =====================================================================
// [TV2] UC31 – GET /api/staff/statistics?year=&month=&top=
// Giống StatisticsService.getStatistics của backend (một API trả StatisticsResponse).
// =====================================================================
const LOW_STOCK_THRESHOLD = 5;
const DEFAULT_TOP = 10;
const MAX_TOP = 50;
const REVENUE_STATUSES = ['COMPLETED', 'RETURNED'];
const ORDER_STATUSES = ['PENDING', 'CONFIRMED', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'DELIVERY_FAILED', 'RETURNED'];
const RETURN_TYPES = ['FAILED_DELIVERY', 'CUSTOMER_RETURN'];
const fail400 = (message) => { const e = new Error(message); e.status = 400; throw e; };

/** refundAmount chỉ tính khi phiếu khách trả đã RECEIVED, hoặc NOT_RECEIVED đã APPROVED */
function countedReturn(r) {
  return !!r && r.returnType === 'CUSTOMER_RETURN'
    && (r.status === 'RECEIVED' || (r.returnReason === 'NOT_RECEIVED' && r.status === 'APPROVED'));
}

export async function getStatistics(q = {}) {
  staff();
  let year = q.year == null || q.year === '' ? null : Number(q.year);
  let month = q.month == null || q.month === '' ? null : Number(q.month);
  if (year == null && month == null) { const t = todayStr(); year = Number(t.slice(0, 4)); month = Number(t.slice(5, 7)); }
  if (year == null || month == null) fail400('Vui lòng nhập cả năm và tháng');
  if (month < 1 || month > 12) fail400('Tháng phải từ 1 đến 12');
  if (year < 2000 || year > 9999) fail400('Năm không hợp lệ');
  const top = q.top == null || q.top === '' ? DEFAULT_TOP : Number(q.top);
  if (top < 1 || top > MAX_TOP) fail400('Số sản phẩm bán chạy phải từ 1 đến ' + MAX_TOP);
  const ym = `${year}-${String(month).padStart(2, '0')}`;
  const inMonth = (s) => !!s && String(s).slice(0, 7) === ym;
  const recordOf = (orderId) => db.returnRecords.find((r) => r.orderId === orderId);

  // Doanh thu đã chốt tháng M
  const finalized = db.orders.filter((o) => inMonth(o.finalizedAt) && REVENUE_STATUSES.includes(o.orderStatus));
  let finalizedRevenue = 0, finalizedRefundAmount = 0;
  for (const o of finalized) {
    const r = recordOf(o.orderId);
    const refund = countedReturn(r) ? (r.refundAmount || 0) : 0;
    finalizedRevenue += o.totalAmount - refund;
    finalizedRefundAmount += refund;
  }
  // Tạm tính: COMPLETED chưa chốt sổ (mọi thời điểm)
  const provisional = db.orders.filter((o) => o.orderStatus === 'COMPLETED' && !o.finalizedAt);

  // Bán chạy: Σ(mua − trả) của đơn chốt sổ trong tháng
  const ids = new Set(finalized.map((o) => o.orderId));
  const productOfVariant = (variantId) => byId.product(byId.variant(variantId)?.productId);
  const sold = new Map();
  for (const d of db.orderDetails.filter((x) => ids.has(x.orderId))) {
    const p = productOfVariant(d.variantId);
    if (!p) continue;
    const cur = sold.get(p.productId) || { productId: p.productId, productName: p.productName, soldQuantity: 0, returnedQuantity: 0 };
    cur.soldQuantity += d.quantity;
    sold.set(p.productId, cur);
  }
  for (const it of db.returnItems.filter((x) => ids.has(x.orderId) && countedReturn(recordOf(x.orderId)))) {
    const p = productOfVariant(it.variantId);
    if (p && sold.has(p.productId)) sold.get(p.productId).returnedQuantity += it.quantity;
  }
  const bestSellers = [...sold.values()]
    .map((b) => ({ ...b, netQuantity: b.soldQuantity - b.returnedQuantity }))
    .filter((b) => b.netQuantity > 0)
    .sort((a, b) => b.netQuantity - a.netQuantity)
    .slice(0, top);

  // Sắp hết hàng: stock ≤ 5 của sản phẩm và danh mục đang bán
  const lowStocks = db.colorStocks
    .filter((cs) => cs.stock <= LOW_STOCK_THRESHOLD)
    .map((cs) => ({ cs, v: byId.variant(cs.variantId) }))
    .map((x) => ({ ...x, p: x.v && byId.product(x.v.productId) }))
    .filter((x) => x.p && x.p.status && byId.category(x.p.categoryId)?.status)
    .sort((a, b) => a.cs.stock - b.cs.stock)
    .map(({ cs, v, p }) => ({ productId: p.productId, productName: p.productName, variantId: v.variantId, size: v.size, colorId: cs.colorId, colorName: byId.color(cs.colorId)?.name, stock: cs.stock }));

  // Số đơn theo trạng thái (toàn hệ thống)
  const orderCountByStatus = Object.fromEntries(ORDER_STATUSES.map((st) => [st, db.orders.filter((o) => o.orderStatus === st).length]));

  // Chi phí ship chiều về theo loại phiếu, phiếu tạo trong tháng M và hàng thực sự gửi về
  const returnCosts = RETURN_TYPES.map((type) => {
    const list = db.returnRecords.filter((r) => inMonth(r.createdAt) && r.returnType === type
      && (type === 'FAILED_DELIVERY' || ['IN_TRANSIT', 'RECEIVED'].includes(r.status)));
    return { returnType: type, recordCount: list.length, totalReturnShippingCost: sum(list, (r) => r.returnShippingCost) };
  });

  return {
    year, month,
    finalizedRevenue, finalizedOrderCount: finalized.length, finalizedRefundAmount,
    provisionalRevenue: sum(provisional, (o) => o.totalAmount), provisionalOrderCount: provisional.length,
    bestSellers, lowStocks, orderCountByStatus, returnCosts,
  };
}
