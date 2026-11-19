// Giả lập CartController (phần TV2): UC03, UC08
// - Customer: giỏ lưu trên "server" (db.carts)
// - Guest: giỏ lưu ở trình duyệt (cartSlice), server chỉ tính giá qua /api/public/cart/preview
import { db, save, fail, lineInfo, requireRole } from '../store.js';
import { currentUser } from '../session.js';

/** Thêm giá hiện tại, tồn kho, cảnh báo cho từng dòng */
export function enrich(items) {
  return items.map((it) => {
    const info = lineInfo(it.variantId, it.colorId);
    const key = `${it.variantId}|${it.colorId}`;
    if (!info) return { ...it, key, unavailable: true, warning: 'Sản phẩm không còn tồn tại' };
    const maxQty = info.product.maxQuantityPerOrder || 5;
    let warning = null;
    if (!info.product.status) warning = 'Sản phẩm đã ngừng bán';
    else if (info.stock === 0) warning = 'Hết hàng';
    else if (it.quantity > info.stock) warning = `Chỉ còn ${info.stock} sản phẩm`;
    else if (it.quantity > maxQty) warning = `Tối đa ${maxQty} sản phẩm mỗi đơn`;
    return {
      ...it,
      ...info,
      key,
      maxQty,
      unitPrice: info.product.finalPrice,
      subtotal: info.product.finalPrice * it.quantity,
      warning,
      unavailable: !info.product.status || info.stock === 0,
    };
  });
}

/** Quy trình 6 bước 4: quantity ≤ stock và ≤ maxQuantityPerOrder */
function checkQty(variantId, colorId, quantity) {
  const info = lineInfo(variantId, colorId);
  if (!info) fail(404, 'Biến thể – màu không tồn tại');
  const maxQty = info.product.maxQuantityPerOrder || 5;
  if (quantity < 1) fail(400, 'Số lượng tối thiểu là 1');
  if (quantity > info.stock) fail(400, `Số lượng vượt tồn kho (còn ${info.stock})`);
  if (quantity > maxQty) fail(400, `Mỗi biến thể – màu chỉ được mua tối đa ${maxQty} trong một đơn`);
}

function myItems() {
  const me = currentUser();
  requireRole(me, 'CUSTOMER');
  return { me, items: (db.carts[me.userId] ||= []) };
}

/** POST /api/public/cart/preview  body: { items, check? } – dùng cho giỏ Guest */
export async function preview({ items = [], check }) {
  if (check) checkQty(check.variantId, check.colorId, check.quantity);
  return enrich(items);
}

/** GET /api/customer/cart */
export async function getCart() {
  return enrich(myItems().items);
}

/** POST /api/customer/cart/items  body: { variantId, colorId, quantity } – trùng thì cộng dồn */
export async function addItem({ variantId, colorId, quantity }) {
  const { me, items } = myItems();
  const found = items.find((i) => i.variantId === variantId && i.colorId === colorId);
  const newQty = (found?.quantity || 0) + quantity;
  checkQty(variantId, colorId, newQty);
  if (found) found.quantity = newQty; else items.push({ variantId, colorId, quantity });
  db.carts[me.userId] = items;
  save();
  return enrich(items);
}

/** PUT /api/customer/cart/items  body: { variantId, colorId, quantity } */
export async function updateItem({ variantId, colorId, quantity }) {
  const { me, items } = myItems();
  checkQty(variantId, colorId, quantity);
  db.carts[me.userId] = items.map((i) => (i.variantId === variantId && i.colorId === colorId ? { ...i, quantity } : i));
  save();
  return enrich(db.carts[me.userId]);
}

/** DELETE /api/customer/cart/items  body: { keys: ['variantId|colorId', ...] } */
export async function removeItems({ keys = [] }) {
  const { me, items } = myItems();
  db.carts[me.userId] = items.filter((i) => !keys.includes(`${i.variantId}|${i.colorId}`));
  save();
  return enrich(db.carts[me.userId]);
}

/** POST /api/customer/cart/merge  body: { items } – quy trình 6 bước 5: cắt ở min(stock, max), bỏ món ngừng bán */
export async function merge({ items: guest = [] }) {
  const { me, items } = myItems();
  for (const g of guest) {
    const info = lineInfo(g.variantId, g.colorId);
    if (!info || !info.product.status) continue;
    const cap = Math.min(info.stock, info.product.maxQuantityPerOrder || 5);
    const f = items.find((i) => i.variantId === g.variantId && i.colorId === g.colorId);
    if (f) f.quantity = Math.min(f.quantity + g.quantity, cap);
    else if (cap > 0) items.push({ ...g, quantity: Math.min(g.quantity, cap) });
  }
  db.carts[me.userId] = items;
  save();
  return enrich(items);
}
