// ============================================================
// DỮ LIỆU GIẢ LẬP (MOCK) – CHỈ DÙNG Ở GIAI ĐOẠN DỰNG GIAO DIỆN
// ------------------------------------------------------------
// db.json được chuyển từ laven_sample_data.sql của nhóm.
// Mọi thay đổi (đặt đơn, đổi trạng thái…) được lưu vào localStorage
// để F5 không mất. Bấm "Đặt lại dữ liệu mẫu" ở góc trái dưới để xóa.
// Khi nối backend: các file trong services/ sẽ gọi api() thay vì store này.
// ============================================================
import seed from './db.json';
import { seedCheckoutDemo } from './checkoutDemo.js';
import { calcSalePrice, productDiscount } from '../utils/pricing.js';
import { todayStr } from '../utils/format.js';

const KEY = 'laven_mock_db_v1';

function normalizeLegacyDrafts(db) {
  for (const product of db.products) {
    delete product.expectedImageCount;
    delete product.draftRequestId;
  }
  return db;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normalizeLegacyDrafts(seedCheckoutDemo(JSON.parse(raw)));
  } catch { /* bỏ qua, dùng seed */ }
  const db = structuredClone(seed);
  db.carts = {};          // { [userId]: [{variantId, colorId, quantity}] }
  db.returnEvidences = [];
  return normalizeLegacyDrafts(seedCheckoutDemo(db));
}

export const db = load();

let timer;
export function save({ immediate = false } = {}) {
  clearTimeout(timer);
  if (immediate) {
    localStorage.setItem(KEY, JSON.stringify(db));
    return;
  }
  timer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* đầy bộ nhớ thì thôi */ }
  }, 100);
}

export function resetMock() {
  localStorage.removeItem(KEY);
  localStorage.removeItem('laven_mock_session');
  localStorage.removeItem('laven_guest_cart');
  localStorage.removeItem('laven_chats');
  window.location.hash = '/';
  window.location.reload();
}

/** Giả lập độ trễ mạng để thấy trạng thái "đang tải" */
export const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));

/** Lỗi giống ErrorResponse { status, message } của backend */
export function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  throw err;
}

/** Sinh mã giống IdGenerator: tiền tố + yyyyMMddHHmmss + 2 số ngẫu nhiên */
export function genId(prefix) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${prefix}${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${p(Math.floor(Math.random() * 100))}`;
}
export function genCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

// ---------------- Truy vấn dùng chung ----------------
export const byId = {
  category: (id) => db.categories.find((c) => c.categoryId === id),
  product: (id) => db.products.find((p) => p.productId === id),
  variant: (id) => db.variants.find((v) => v.variantId === id),
  color: (id) => db.colors.find((c) => c.colorId === id),
  user: (id) => db.users.find((u) => u.userId === id),
  promotion: (id) => db.promotions.find((p) => p.promotionId === id),
  order: (id) => db.orders.find((o) => o.orderId === id),
};

export function stockOf(variantId, colorId) {
  return db.colorStocks.find((s) => s.variantId === variantId && s.colorId === colorId);
}

/** Khuyến mãi PRODUCT đang hiệu lực áp được cho sản phẩm (quy trình 13 bước 1) */
export function productPromotionsFor(product) {
  const today = todayStr();
  return db.promotions.filter((p) => {
    if (p.applyType !== 'PRODUCT' || !p.status || p.startDate > today || p.endDate < today) return false;
    if (db.promotionProducts.some((x) => x.promotionId === p.promotionId && x.productId === product.productId)) return true;
    const brands = db.promotionBrands.filter((x) => x.promotionId === p.promotionId).map((x) => x.brand);
    const cats = db.promotionCategories.filter((x) => x.promotionId === p.promotionId).map((x) => x.categoryId);
    if (brands.length && cats.length) return brands.includes(product.brand) && cats.includes(product.categoryId);
    if (brands.length) return brands.includes(product.brand);
    if (cats.length) return cats.includes(product.categoryId);
    return false;
  });
}

/** Sản phẩm kèm giá bán, giá sau KM, biến thể, màu, tồn kho → dùng cho mọi màn hình */
export function productView(product) {
  const category = byId.category(product.categoryId);
  const variantPrices = db.variants.filter((variant) => variant.productId === product.productId)
    .map((variant) => variant.originalPrice ?? product.originalPrice).filter(Number.isFinite);
  const originalPrice = variantPrices.length ? Math.min(...variantPrices) : product.originalPrice;
  const salePrice = Number.isFinite(originalPrice) ? calcSalePrice(originalPrice, category?.packagingCost ?? 0) : null;
  let best = null;
  let bestD = 0;
  for (const p of salePrice == null ? [] : productPromotionsFor(product)) {
    const d = productDiscount(p, salePrice);
    if (d > bestD) { bestD = d; best = p; }
  }
  const variants = db.variants
    .filter((v) => v.productId === product.productId)
    .sort((a, b) => parseFloat(a.size) - parseFloat(b.size) || a.size.localeCompare(b.size))
    .map((v) => ({
      ...v,
      colors: db.colorStocks
        .filter((s) => s.variantId === v.variantId)
        .map((s) => ({ ...byId.color(s.colorId), stock: s.stock, imageUrl: s.imageUrl })),
    }));
  const colorMap = new Map();
  variants.forEach((v) => v.colors.forEach((c) => colorMap.set(c.colorId, c)));
  const images = db.productImages.filter((i) => i.productId === product.productId);
  return {
    ...product,
    category,
    categoryStatus: category?.status ?? false,
    categoryName: category?.categoryName,
    displayName: `${category?.categoryName ?? ''} ${product.brand} ${product.productName}`.trim(),
    salePrice,
    finalPrice: salePrice == null ? null : salePrice - bestD,
    discount: bestD,
    bestPromotion: best,
    variants,
    colors: [...colorMap.values()],
    totalStock: variants.reduce((s, v) => s + v.colors.reduce((t, c) => t + c.stock, 0), 0),
    images: images.sort((a, b) => Number(b.productImageId === product.coverImageId)
      - Number(a.productImageId === product.coverImageId) || (a.displayOrder ?? Infinity) - (b.displayOrder ?? Infinity)),
    imageCount: Math.max(images.length, 1),
  };
}

/** Thông tin 1 dòng biến thể–màu (dùng cho giỏ, chi tiết đơn) */
export function lineInfo(variantId, colorId) {
  const variant = byId.variant(variantId);
  const product = variant && byId.product(variant.productId);
  const color = byId.color(colorId);
  if (!variant || !product) return null;
  const pv = productView(product);
  return {
    product: pv,
    variant,
    color,
    stock: stockOf(variantId, colorId)?.stock ?? 0,
  };
}

export function toUserResponse(user) {
  if (!user) return null;
  return Object.fromEntries([
    'userId', 'email', 'phone', 'fullName', 'addressLine', 'ward', 'city', 'role', 'status',
    'dateOfBirth', 'gender', 'hireDate', 'lockedDate', 'lockedReason', 'pendingLock',
  ].filter((key) => Object.hasOwn(user, key)).map((key) => [key, user[key]]));
}

/** Đơn hàng kèm chi tiết, khách, phiếu hủy, phiếu trả */
export function orderView(order) {
  const details = db.orderDetails
    .filter((d) => d.orderId === order.orderId)
    .map((d) => ({ ...d, key: `${d.variantId}|${d.colorId}`, ...lineInfo(d.variantId, d.colorId) }));
  const cancellation = db.cancellations.find((c) => c.orderId === order.orderId) || null;
  const ret = db.returnRecords.find((r) => r.orderId === order.orderId) || null;
  return {
    ...order,
    customer: toUserResponse(byId.user(order.customerId)),
    details,
    itemCount: details.reduce((s, d) => s + d.quantity, 0),
    orderPromotion: order.orderPromotionId ? byId.promotion(order.orderPromotionId) : null,
    shippingPromotion: order.shippingPromotionId ? byId.promotion(order.shippingPromotionId) : null,
    confirmedByUser: toUserResponse(byId.user(order.confirmedBy)),
    cancellation: cancellation && {
      ...cancellation,
      cancelledByUser: toUserResponse(byId.user(cancellation.cancelledBy)),
      compensationPromotion: cancellation.compensationPromotionId ? byId.promotion(cancellation.compensationPromotionId) : null,
    },
    returnRecord: ret && {
      ...ret,
      items: db.returnItems
        .filter((i) => i.orderId === order.orderId)
        .map((i) => ({
          ...i,
          ...lineInfo(i.variantId, i.colorId),
          received: i.receivedVariantId ? lineInfo(i.receivedVariantId, i.receivedColorId) : null,
        })),
      evidences: db.returnEvidences.filter((e) => e.orderId === order.orderId),
      receivedByUser: toUserResponse(byId.user(ret.receivedBy)),
    },
  };
}

/** Bảo đảm người dùng có quyền (giống SecurityConfig) */
export function requireRole(user, ...roles) {
  if (!user) fail(401, 'Chưa đăng nhập hoặc phiên đăng nhập đã hết hạn');
  if (!roles.includes(user.role)) fail(403, 'Bạn không có quyền thực hiện thao tác này');
}
