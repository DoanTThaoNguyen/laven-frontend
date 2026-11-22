// Giả lập CartController + CartService (phần TV2): UC03, UC08
// Trả về đúng dạng backend: CartResponse { items: CartItemResponse[], estimatedTotal }
// - Customer: giỏ lưu trên "server" (db.carts)
// - Guest: giỏ lưu ở trình duyệt (cartSlice), server chỉ tính giá qua /api/public/cart/preview
import { db, save, fail, lineInfo, requireRole } from '../store.js';
import { currentUser } from '../session.js';

const DEFAULT_MAX_QUANTITY = 5;
const up = (c) => (c || '').trim().toUpperCase();
const maxOf = (info) => info.product.maxQuantityPerOrder || DEFAULT_MAX_QUANTITY;

/** Giống CartService.buildItem: cắt số lượng vượt mức và ghi cảnh báo */
function buildItem(variantId, colorId, quantity) {
  const info = lineInfo(variantId, colorId);
  if (!info || !info.color) {
    return { variantId, colorId, quantity, available: false, warning: 'Sản phẩm không có màu này' };
  }
  const sellable = !!info.product.status;
  const inStock = info.stock;
  const max = maxOf(info);
  const available = sellable && inStock > 0;
  let warning = null;
  let q = quantity;
  if (!sellable) warning = 'Sản phẩm đã ngừng bán';
  else if (inStock <= 0) warning = 'Hết hàng';
  else if (quantity > Math.min(inStock, max)) { q = Math.min(inStock, max); warning = 'Số lượng đã được điều chỉnh theo tồn kho hoặc giới hạn mỗi đơn'; }
  return {
    variantId, colorId,
    colorName: info.color.name,
    productId: info.product.productId,
    productName: info.product.displayName,
    size: info.variant.size,
    quantity: q,
    originalPrice: info.product.salePrice,
    unitPrice: info.product.finalPrice,
    subtotal: available ? q * info.product.finalPrice : 0,
    stock: inStock,
    maxQuantityPerOrder: max,
    available,
    warning,
  };
}

function toCartResponse(items) {
  const list = items.map((i) => buildItem(i.variantId, up(i.colorId), i.quantity));
  return { items: list, estimatedTotal: list.filter((x) => x.available).reduce((s, x) => s + x.subtotal, 0) };
}

/** Giống CartService.validateQuantity */
function checkQty(variantId, colorId, quantity) {
  if (!variantId || !colorId) fail(400, 'Thiếu mã biến thể hoặc mã màu');
  if (!quantity || quantity <= 0) fail(400, 'Số lượng phải lớn hơn 0');
  const info = lineInfo(variantId, colorId);
  if (!info || !info.color) fail(400, 'Sản phẩm không có màu này');
  if (!info.product.status) fail(400, 'Sản phẩm đã ngừng bán');
  if (quantity > info.stock) fail(400, 'Số lượng vượt quá tồn kho');
  if (quantity > maxOf(info)) fail(400, 'Vượt quá số lượng tối đa cho phép mỗi đơn');
}

function myItems() {
  const me = currentUser();
  requireRole(me, 'CUSTOMER');
  return { me, items: (db.carts[me.userId] ||= []) };
}

/** Xem giỏ: số lượng bị cắt thì ghi lại vào giỏ (giống buildCart) */
function buildCart(me) {
  const res = toCartResponse(db.carts[me.userId] || []);
  db.carts[me.userId] = (db.carts[me.userId] || []).map((i) => {
    const r = res.items.find((x) => x.variantId === i.variantId && x.colorId === up(i.colorId));
    return r && r.quantity > 0 && r.quantity !== i.quantity ? { ...i, quantity: r.quantity } : i;
  });
  save();
  return res;
}

/** POST /api/public/cart/preview  body: { items } – Guest; không báo lỗi, chỉ cắt số lượng + cảnh báo */
export async function preview({ items = [] }) {
  return toCartResponse(items.filter((i) => i && i.variantId && i.colorId).map((i) => ({ ...i, quantity: i.quantity || 0 })));
}

/** GET /api/customer/cart/items */
export async function getCart() {
  return buildCart(myItems().me);
}

/** POST /api/customer/cart/items  body: { variantId, colorId, quantity } – trùng thì cộng dồn */
export async function addItem({ variantId, colorId, quantity }) {
  const { me, items } = myItems();
  const c = up(colorId);
  if (!quantity || quantity <= 0) fail(400, 'Số lượng phải lớn hơn 0');
  const found = items.find((i) => i.variantId === variantId && up(i.colorId) === c);
  const newQty = (found?.quantity || 0) + quantity;
  checkQty(variantId, c, newQty);
  if (found) found.quantity = newQty; else items.push({ variantId, colorId: c, quantity });
  db.carts[me.userId] = items;
  return buildCart(me);
}

/** PUT /api/customer/cart/items  body: { variantId, colorId, quantity } – đặt đúng số gửi lên */
export async function updateItem({ variantId, colorId, quantity }) {
  const { me, items } = myItems();
  const c = up(colorId);
  if (!items.some((i) => i.variantId === variantId && up(i.colorId) === c)) fail(404, 'Món này không có trong giỏ hàng');
  checkQty(variantId, c, quantity);
  db.carts[me.userId] = items.map((i) => (i.variantId === variantId && up(i.colorId) === c ? { ...i, quantity } : i));
  return buildCart(me);
}

/** DELETE /api/customer/cart/items?variantId=..&colorId=.. – xóa một món */
export async function removeItem({ variantId, colorId }) {
  const { me, items } = myItems();
  if (!variantId || !colorId) fail(400, 'Thiếu mã biến thể hoặc mã màu');
  db.carts[me.userId] = items.filter((i) => !(i.variantId === variantId && up(i.colorId) === up(colorId)));
  return buildCart(me);
}

/** POST /api/customer/cart/merge  body: { items } – cộng dồn, cắt ở min(stock, max), bỏ món ngừng bán */
export async function merge({ items: guest = [] }) {
  const { me, items } = myItems();
  for (const g of guest) {
    if (!g || !g.variantId || !g.colorId || !(g.quantity > 0)) continue;
    const c = up(g.colorId);
    const info = lineInfo(g.variantId, c);
    if (!info || !info.color || !info.product.status) continue;
    const cap = Math.min(info.stock, maxOf(info));
    if (cap <= 0) continue;
    const f = items.find((i) => i.variantId === g.variantId && up(i.colorId) === c);
    if (f) f.quantity = Math.min(f.quantity + g.quantity, cap);
    else items.push({ variantId: g.variantId, colorId: c, quantity: Math.min(g.quantity, cap) });
  }
  db.carts[me.userId] = items;
  return buildCart(me);
}
