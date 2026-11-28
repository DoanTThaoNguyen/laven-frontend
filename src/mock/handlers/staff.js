// Nhóm API Quản lý (Staff + Admin): UC17–UC31
// Endpoint thật: /api/staff/...  (SecurityConfig: hasAnyRole STAFF, ADMIN)
import { db, save, fail, genId, genCode, byId, orderView, stockOf, productView, requireRole } from '../store.js';
import { currentUser } from '../session.js';
import { doCancel } from './order.js';
import { nowStr, todayStr, toDate, addDays } from '../../utils/format.js';
import { ceil1000, calcSalePrice } from '../../utils/pricing.js';
import { toUserResponse } from './auth.js';

function staff() {
  const me = currentUser();
  requireRole(me, 'STAFF', 'ADMIN');
  return me;
}
function getOrderOrFail(id) {
  const o = byId.order(id);
  if (!o) fail(404, 'Không tìm thấy đơn hàng');
  return o;
}
const ACTIVE = ['PENDING', 'CONFIRMED', 'SHIPPING', 'DELIVERED'];

// ======================= ĐƠN HÀNG (UC21–UC25) =======================
/** GET /api/staff/orders?status=&paymentStatus=&keyword=&customerId= */
export async function listOrders(f = {}) {
  staff();
  let list = [...db.orders];
  if (f.status) list = list.filter((o) => o.orderStatus === f.status);
  if (f.paymentStatus) list = list.filter((o) => o.paymentStatus === f.paymentStatus);
  if (f.paymentMethod) list = list.filter((o) => o.paymentMethod === f.paymentMethod);
  if (f.customerId) list = list.filter((o) => o.customerId === f.customerId);
  const kw = (f.keyword || '').trim().toLowerCase();
  if (kw) list = list.filter((o) => o.orderId.toLowerCase().includes(kw) || o.receiverName.toLowerCase().includes(kw) || o.receiverPhone.includes(kw));
  return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(orderView);
}
export async function getOrder(id) { staff(); return orderView(getOrderOrFail(id)); }

export async function countOrdersByStatus() {
  const m = {};
  db.orders.forEach((o) => { m[o.orderStatus] = (m[o.orderStatus] || 0) + 1; });
  return m;
}

/** PUT /api/staff/orders/{id}/status  body: { status, trackingCode } – bảng chuyển trạng thái OrderStatus */
export async function updateOrderStatus(id, to, extra = {}) {
  const me = staff();
  const o = getOrderOrFail(id);
  const from = o.orderStatus;
  const ok = (cond, msg) => { if (!cond) fail(409, msg); };
  if (to === 'CONFIRMED') {
    ok(from === 'PENDING', 'Chỉ xác nhận đơn đang chờ xác nhận');
    ok(o.paymentMethod !== 'BANK_TRANSFER' || o.paymentStatus === 'PAID', 'Đơn chuyển khoản phải được xác nhận thanh toán (PAID) trước');
    Object.assign(o, { orderStatus: 'CONFIRMED', confirmedBy: me.userId, confirmedAt: nowStr() });
  } else if (to === 'SHIPPING') {
    ok(from === 'CONFIRMED', 'Chỉ giao vận chuyển đơn đang xử lý');
    if (!extra.trackingCode?.trim()) fail(400, 'Vui lòng nhập mã vận đơn');
    Object.assign(o, { orderStatus: 'SHIPPING', trackingCode: extra.trackingCode.trim(), shippingAt: nowStr() });
  } else if (to === 'DELIVERED') {
    ok(from === 'SHIPPING', 'Chỉ cập nhật đã giao cho đơn đang vận chuyển');
    Object.assign(o, { orderStatus: 'DELIVERED', deliveredAt: nowStr() });
  } else if (to === 'COMPLETED') {
    ok(from === 'DELIVERED', 'Chỉ hoàn thành đơn đã giao');
    ok(o.paymentStatus === 'PAID', 'Đơn phải được thanh toán (PAID) mới hoàn thành');
    Object.assign(o, { orderStatus: 'COMPLETED', completedAt: nowStr() });
    afterOrderEnded(o.customerId);
  } else if (to === 'DELIVERY_FAILED') {
    ok(from === 'SHIPPING', 'Chỉ báo giao thất bại cho đơn đang vận chuyển');
    o.orderStatus = 'DELIVERY_FAILED';
    const ship = db.shipCosts.find((c) => c.city === o.receiverCity);
    db.returnRecords.push({
      orderId: o.orderId, returnType: 'FAILED_DELIVERY', returnReason: null, note: extra.note || null, status: 'IN_TRANSIT',
      rejectionReason: null, returnShippingCost: ship?.priceShip || 0, refundAmount: o.paymentStatus === 'PAID' ? o.totalAmount : 0,
      refundBankName: null, refundAccountNumber: null, refundAccountName: null, createdAt: nowStr(), approvedAt: null, receivedAt: null, receivedBy: null,
    });
    db.orderDetails.filter((d) => d.orderId === o.orderId).forEach((d) =>
      db.returnItems.push({ orderId: o.orderId, variantId: d.variantId, colorId: d.colorId, quantity: d.quantity, damagedQuantity: 0, inspectionNote: null, receivedVariantId: null, receivedColorId: null }));
    if (o.paymentStatus === 'PAID') o.paymentStatus = 'REFUND_PENDING';
    autoLockCheck(o.customerId);
  } else fail(400, 'Trạng thái không hợp lệ');
  save();
  return orderView(o);
}

/** PUT /api/staff/orders/{id}/payment  body: { result: PAID | FAILED | REFUNDED } – bảng PaymentStatus */
export async function updatePayment(id, result) {
  staff();
  const o = getOrderOrFail(id);
  const p = o.paymentStatus;
  if (result === 'PAID') {
    const bank = o.paymentMethod === 'BANK_TRANSFER' && p === 'WAITING';
    const cod = o.paymentMethod === 'COD' && p === 'PENDING' && o.orderStatus === 'DELIVERED';
    if (!bank && !cod) fail(409, o.paymentMethod === 'COD' ? 'COD chỉ xác nhận đã thanh toán khi đơn đã giao' : 'Chỉ xác nhận khi khách đã báo chuyển khoản');
    Object.assign(o, { paymentStatus: 'PAID', paidAt: nowStr() });
  } else if (result === 'FAILED') {
    if (p !== 'WAITING') fail(409, 'Chỉ đánh dấu thất bại khi đang chờ xác nhận thanh toán');
    o.paymentStatus = 'FAILED';
  } else if (result === 'REFUNDED') {
    if (p !== 'REFUND_PENDING') fail(409, 'Đơn không ở trạng thái chờ hoàn tiền');
    Object.assign(o, { paymentStatus: 'REFUNDED', refundedAt: nowStr() });
  } else fail(400, 'Kết quả không hợp lệ');
  save();
  return orderView(o);
}

/** POST /api/staff/orders/{id}/cancel  body: { reason } – UC25 + cấp mã bồi thường UC34 */
export async function cancelByStaff(id, reason) {
  const me = staff();
  const o = getOrderOrFail(id);
  if (!reason?.trim()) fail(400, 'Vui lòng nhập lý do hủy');
  if (o.orderStatus !== 'PENDING') fail(409, 'Chỉ hủy được đơn đang chờ xác nhận');
  if (o.paymentStatus === 'WAITING') fail(409, 'Đơn đang chờ đối soát thanh toán, hãy xác nhận thanh toán trước');
  const c = doCancel(o, reason.trim(), me.userId);
  // Quy trình 14 bước 3 – tạo mã từ mã mẫu KM00000000
  const T = db.promotions.find((p) => p.code === 'KM00000000');
  const base = o.totalAmount;
  const isPercent = T.discountType === 'PERCENT';
  const value = isPercent ? T.discountValue : ceil1000((base * T.discountValue) / 100);
  const maxV = isPercent ? ceil1000((base * T.maxDiscountValue) / 100) : value;
  const end = addDays(new Date(), 30).toISOString().slice(0, 10);
  const promo = {
    promotionId: genId('PRM'), name: 'Khuyến mãi bồi thường đơn ' + o.orderId, description: 'Cấp tự động khi cửa hàng hủy đơn',
    applyType: 'ORDER', code: genCode(), discountType: T.discountType, discountValue: value, minOrderValue: 0, maxDiscountValue: maxV,
    startDate: todayStr(), endDate: end, status: true, customerId: o.customerId, maxOrderUsage: 1,
  };
  db.promotions.push(promo);
  c.compensationPromotionId = promo.promotionId;
  afterOrderEnded(o.customerId);
  save();
  return { order: orderView(o), compensation: promo };
}

// ---------------- Tự động khóa (UC35) ----------------
function autoLockCheck(customerId) {
  const u = byId.user(customerId);
  const failed = db.orders.filter((o) => o.customerId === customerId && o.orderStatus === 'DELIVERY_FAILED').length;
  if (failed < 5 || !u.status) return;
  const hasActive = db.orders.some((o) => o.customerId === customerId && ACTIVE.includes(o.orderStatus));
  if (hasActive) u.pendingLock = true;
  else Object.assign(u, { status: false, pendingLock: false, lockedDate: todayStr(), lockedReason: 'Tự động khóa: đạt 5 đơn giao thất bại' });
}
function afterOrderEnded(customerId) {
  const u = byId.user(customerId);
  if (!u?.pendingLock) return;
  if (!db.orders.some((o) => o.customerId === customerId && ACTIVE.includes(o.orderStatus)))
    Object.assign(u, { status: false, pendingLock: false, lockedDate: todayStr(), lockedReason: 'Tự động khóa: đạt 5 đơn giao thất bại' });
}

// ======================= TRẢ HÀNG (UC26–UC28) =======================
/** GET /api/staff/returns?status=&type= */
export async function listReturns(f = {}) {
  staff();
  let list = db.returnRecords.map((r) => ({ ...r, order: orderView(byId.order(r.orderId)) })).filter((r) => r.order);
  if (f.status) list = list.filter((r) => r.status === f.status);
  if (f.type) list = list.filter((r) => r.returnType === f.type);
  return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
function rec(orderId) {
  const r = db.returnRecords.find((x) => x.orderId === orderId);
  if (!r) fail(404, 'Không tìm thấy phiếu trả hàng');
  return r;
}

/** POST /api/staff/returns/{orderId}/approve */
export async function approveReturn(orderId) {
  staff();
  const r = rec(orderId);
  if (r.status !== 'REQUESTED') fail(409, 'Chỉ duyệt phiếu đang chờ duyệt');
  const o = byId.order(orderId);
  const items = db.returnItems.filter((i) => i.orderId === orderId);
  Object.assign(r, { status: 'APPROVED', approvedAt: nowStr() });
  if (r.returnReason === 'MANUFACTURER_DEFECT') items.forEach((i) => { i.damagedQuantity = i.quantity; });
  if (r.returnReason === 'WRONG_ITEM') items.forEach((i) => { stockOf(i.variantId, i.colorId).stock += i.quantity; });
  if (r.returnReason === 'NOT_RECEIVED') Object.assign(o, { orderStatus: 'RETURNED', paymentStatus: 'REFUND_PENDING', finalizedAt: nowStr() });
  save();
}
/** POST /api/staff/returns/{orderId}/reject  body: { rejectionReason } */
export async function rejectReturn(orderId, reason) {
  staff();
  const r = rec(orderId);
  if (r.status !== 'REQUESTED') fail(409, 'Chỉ từ chối phiếu đang chờ duyệt');
  if (!reason?.trim()) fail(400, 'Vui lòng nhập lý do từ chối');
  Object.assign(r, { status: 'REJECTED', rejectionReason: reason.trim() });
  byId.order(orderId).finalizedAt = nowStr();
  save();
}
/** POST /api/staff/returns/{orderId}/in-transit */
export async function markInTransit(orderId) {
  staff();
  const r = rec(orderId);
  if (r.status !== 'APPROVED' || r.returnReason === 'NOT_RECEIVED') fail(409, 'Chỉ cập nhật hàng đang về cho phiếu đã duyệt');
  r.status = 'IN_TRANSIT';
  save();
}
/**
 * POST /api/staff/returns/{orderId}/receive
 * body: { items:[{variantId,colorId,damagedQuantity,inspectionNote,receivedVariantId,receivedColorId}] }
 * Cập nhật kho theo bảng quy trình 16
 */
export async function receiveReturn(orderId, items) {
  const me = staff();
  const r = rec(orderId);
  if (r.status !== 'IN_TRANSIT') fail(409, 'Chỉ nhận hàng cho phiếu đang về');
  const o = byId.order(orderId);
  for (const input of items) {
    const it = db.returnItems.find((i) => i.orderId === orderId && i.variantId === input.variantId && i.colorId === input.colorId);
    const dmg = Number(input.damagedQuantity) || 0;
    if (dmg < 0 || dmg > it.quantity) fail(400, 'Số lượng hư hỏng phải từ 0 đến số lượng trả');
    if (dmg > 0 && !input.inspectionNote?.trim()) fail(400, 'Món có hư hỏng phải ghi chú kiểm tra');
    it.inspectionNote = input.inspectionNote || null;
    if (r.returnType === 'FAILED_DELIVERY' || ['NOT_AS_DESCRIBED', 'OTHER'].includes(r.returnReason)) {
      it.damagedQuantity = dmg;
      stockOf(it.variantId, it.colorId).stock += it.quantity - dmg;
    } else if (r.returnReason === 'WRONG_ITEM') {
      if (!input.receivedVariantId || !input.receivedColorId) fail(400, 'Vui lòng chọn món thực nhận (món gửi nhầm)');
      const sB = stockOf(input.receivedVariantId, input.receivedColorId);
      if (!sB) fail(400, 'Món thực nhận không có trong kho');
      it.damagedQuantity = dmg;
      it.receivedVariantId = input.receivedVariantId;
      it.receivedColorId = input.receivedColorId;
      sB.stock = Math.max(0, sB.stock - dmg);
    }
    // MANUFACTURER_DEFECT: không đổi kho
  }
  Object.assign(r, { status: 'RECEIVED', receivedAt: nowStr(), receivedBy: me.userId });
  if (r.returnType === 'CUSTOMER_RETURN') Object.assign(o, { orderStatus: 'RETURNED', paymentStatus: 'REFUND_PENDING' });
  o.finalizedAt = nowStr();
  save();
}

// ======================= SẢN PHẨM, KHO (UC17–UC20) =======================
export async function listProductsAdmin(f = {}) {
  staff();
  let list = db.products.map(productView);
  const kw = (f.keyword || '').toLowerCase();
  if (kw) list = list.filter((p) => p.displayName.toLowerCase().includes(kw) || p.productId.toLowerCase().includes(kw));
  if (f.category) list = list.filter((p) => p.categoryId === f.category);
  if (f.status === 'on') list = list.filter((p) => p.status);
  if (f.status === 'off') list = list.filter((p) => !p.status);
  if (f.status === 'low-stock') list = list.filter((p) => p.status && p.category?.status
    && p.variants.some((variant) => variant.colors.some((color) => color.stock <= 5)));
  return list.sort((a, b) => b.productId.localeCompare(a.productId));
}

export async function listProductAdminPage({ keyword, categoryId, status, lowStock, comingSoon, productIdPrefix, page = 0 } = {}) {
  const index = Number(page);
  if (!Number.isInteger(index) || index < 0 || index > 214748364) fail(400, 'Số trang không hợp lệ');
  const state = lowStock === true || lowStock === 'true' ? 'low-stock'
    : status === true || status === 'true' ? 'on' : status === false || status === 'false' ? 'off' : undefined;
  const term = keyword?.trim().toLowerCase();
  const filterComingSoon = comingSoon == null ? undefined : comingSoon === true || comingSoon === 'true';
  const products = (await listProductsAdmin({ category: categoryId, status: state }))
    .map((product) => ({ ...product, comingSoon: product.status && product.colors.length === 0 }))
    .filter((product) => {
      const matchesKeyword = !term || `${product.brand} ${product.productName}`.toLowerCase().includes(term)
        || product.productId.toLowerCase().includes(term);
      return matchesKeyword && (!productIdPrefix || product.productId.startsWith(productIdPrefix))
        && (filterComingSoon === undefined || product.comingSoon === filterComingSoon)
        && (state !== 'off' || product.expectedImageCount == null);
    })
    .sort((a, b) => b.productId.localeCompare(a.productId));
  const start = index * 10;
  return { products: products.slice(start, start + 10), total: products.length,
    nextPage: start + 10 < products.length ? index + 1 : null };
}
export async function getProductAdmin(id) {
  staff();
  const p = byId.product(id);
  if (!p) fail(404, 'Không tìm thấy sản phẩm');
  const product = productView(p);
  return { ...product, variants: product.variants.map((variant) => {
    const originalPrice = variant.originalPrice ?? p.originalPrice;
    return { ...variant, originalPrice, salePrice: calcSalePrice(originalPrice, product.category?.packagingCost ?? 0) };
  }) };
}
/** POST /api/staff/products  |  PUT /api/staff/products/{id} */
export async function saveProduct(data) {
  staff();
  if (!data.productName?.trim()) fail(400, 'Tên sản phẩm không được rỗng');
  if (!data.categoryId) fail(400, 'Vui lòng chọn loại sản phẩm');
  if (!data.brand?.trim()) fail(400, 'Thương hiệu không được rỗng');
  const max = Number(data.maxQuantityPerOrder) || 5;
  if (max < 1) fail(400, 'Số lượng tối đa mỗi đơn phải ≥ 1');
  const fields = {
    productName: data.productName.trim(), categoryId: data.categoryId, brand: data.brand.trim(), origin: data.origin || null,
    material: data.material || null, description: data.description || null,
    waterResistance: data.waterResistance || null, wheel: data.wheel || null, zipper: data.zipper || null,
    warranty: data.warranty || null, maxQuantityPerOrder: max,
  };
  let p;
  if (data.productId) { p = byId.product(data.productId); Object.assign(p, fields); }
  else {
    const status = data.status !== false;
    const reason = data.stopSellingReason?.trim();
    if (!status && !reason) fail(400, 'Ngừng bán phải ghi lý do');
    p = { productId: genId('PRO'), ...fields, status, stopSellingReason: status ? null : reason };
    db.products.push(p);
  }
  save();
  return productView(p);
}
export async function patchProduct(id, changes) {
  staff();
  const p = byId.product(id);
  if (!p) fail(404, 'Không tìm thấy sản phẩm');
  const updatesStatus = 'status' in changes || 'stopSellingReason' in changes;
  const status = changes.status ?? p.status;
  const reason = ('stopSellingReason' in changes ? changes.stopSellingReason : p.stopSellingReason)?.trim();
  if (updatesStatus && !status && !reason) fail(400, 'Ngừng bán phải ghi lý do');
  await saveProduct({ ...p, ...changes, productId: id });
  if (updatesStatus) Object.assign(p, { status, stopSellingReason: status ? null : reason });
  save();
  return productView(p);
}

export async function setProductStatus(id, status, reason) {
  staff();
  const p = byId.product(id);
  if (!status && !reason?.trim()) fail(400, 'Ngừng bán phải ghi lý do');
  Object.assign(p, { status, stopSellingReason: status ? null : reason.trim() });
  save();
}
export async function createProductDraft({ requestId, product, variants, imageCount, newColors = [] }) {
  staff();
  const existing = db.products.find((p) => p.draftRequestId === requestId);
  if (existing) return productView(existing);
  const sizes = variants.map(({ variant }) => variant.size.trim().toLowerCase());
  if (new Set(sizes).size !== sizes.length) fail(400, 'Kích thước không được trùng nhau');
  const saved = await saveProduct({ ...product, categoryId: product.category.categoryId });
  const draft = byId.product(saved.productId);
  Object.assign(draft, { status: false, draftRequestId: requestId, expectedImageCount: imageCount });
  for (const color of newColors) {
    if (!byId.color(color.colorId)) db.colors.push(color);
  }
  for (const { variant, stocks } of variants) {
    const variantId = genId('VAR');
    db.variants.push({ ...variant, variantId, productId: draft.productId });
    for (const [colorId, stock] of Object.entries(stocks)) db.colorStocks.push({ variantId, colorId, stock });
  }
  save();
  return productView(draft);
}

export async function getProductStocks(id) {
  const product = await getProductAdmin(id);
  return product.variants.flatMap(({ variantId, colors }) => colors.map((color) => ({ id: { variantId }, color })));
}

export async function getProductImages(id) {
  return (await getProductAdmin(id)).images;
}

export async function saveProductImage(id, image) {
  staff();
  const product = await getProductAdmin(id);
  if (image.variantId && !product.variants.some(({ variantId, colors }) => variantId === image.variantId
    && colors.some(({ colorId }) => colorId === image.colorId))) fail(400, 'Kích thước và màu của ảnh không khớp với sản phẩm');
  const existing = db.productImages.find((row) => row.productId === id
    && (image.displayOrder == null ? row.imageUrl === image.imageUrl : row.displayOrder === image.displayOrder));
  if (existing) return existing;
  const saved = { ...image, productId: id, productImageId: genId('IMG') };
  db.productImages.push(saved);
  try {
    save({ immediate: true });
    return saved;
  } catch {
    db.productImages.pop();
    fail(400, 'Bộ nhớ trình duyệt đã đầy. Hãy dùng ảnh nhỏ hơn hoặc chạy với backend.');
  }
}

export async function publishProductDraft(id) {
  const product = await getProductAdmin(id);
  if (product.status) return product;
  if (product.images.filter((image) => image.displayOrder != null).length !== product.expectedImageCount) fail(409, 'Chưa lưu đủ ảnh sản phẩm');
  if (!product.variants.length || product.variants.some((variant) => !variant.colors.length)) fail(409, 'Mỗi kích thước cần ít nhất một màu và tồn kho');
  const draft = byId.product(id);
  Object.assign(draft, { status: true, expectedImageCount: null });
  save();
  return productView(draft);
}

export async function setProductCover(id, imageId) {
  staff();
  if (!db.productImages.some((image) => image.productId === id && image.productImageId === imageId)) fail(404, 'Không tìm thấy ảnh sản phẩm');
  byId.product(id).coverImageId = imageId;
  save();
}

export async function clearProductCover(id) {
  staff();
  const product = byId.product(id);
  if (!product) fail(404, 'Không tìm thấy sản phẩm');
  product.coverImageId = null;
  save();
}

export async function replaceProductImage(imageId, imageUrl) {
  staff();
  const image = db.productImages.find((row) => row.productImageId === imageId);
  if (!image) fail(404, 'Không tìm thấy ảnh sản phẩm');
  image.imageUrl = imageUrl;
  save();
  return image;
}

export async function deleteProductImage(imageId) {
  staff();
  const index = db.productImages.findIndex((image) => image.productImageId === imageId);
  if (index < 0) fail(404, 'Không tìm thấy ảnh sản phẩm');
  db.productImages.splice(index, 1);
  save();
}

/** POST /api/staff/products/{id}/variants */
export async function saveVariant(productId, v) {
  staff();
  if (!v.size?.trim()) fail(400, 'Kích thước không được rỗng');
  const nums = ['weight', 'capacity', 'length', 'width', 'height'];
  for (const k of nums) if (v[k] !== '' && v[k] != null && Number(v[k]) <= 0) fail(400, 'Thông số phải lớn hơn 0');
  const originalPrice = Number(v.originalPrice);
  if (!Number.isInteger(originalPrice) || originalPrice <= 1000 || originalPrice > 2147483647) fail(400, 'Giá nhập phải là số nguyên lớn hơn 1.000 đồng');
  const data = { size: v.size.trim(), originalPrice, ...Object.fromEntries(nums.map((k) => [k, v[k] === '' || v[k] == null ? null : Number(v[k])])) };
  if (v.variantId) Object.assign(byId.variant(v.variantId), data);
  else db.variants.push({ variantId: genId('VAR'), productId, ...data });
  save();
}
/** PUT /api/staff/stocks  body: { variantId, colorId, stock } */
export async function setStock(variantId, colorId, stock, imageUrl) {
  staff();
  const n = Number(stock);
  if (!Number.isInteger(n) || n < 0) fail(400, 'Tồn kho phải là số nguyên không âm');
  const s = stockOf(variantId, colorId);
  if (s) s.stock = n; else db.colorStocks.push({ variantId, colorId, stock: n, imageUrl });
  save();
}
export async function updateStockImage(variantId, colorId, imageUrl) {
  staff();
  const stock = stockOf(variantId, colorId);
  if (!stock) fail(404, 'Không tìm thấy biến thể màu');
  stock.imageUrl = imageUrl;
  save();
}
export async function listColors() { return [...db.colors]; }
export async function createColor(colorId, name) {
  staff();
  const hex = (colorId || '').toUpperCase();
  if (!/^#[0-9A-F]{6}$/.test(hex)) fail(400, 'Mã màu phải là HEX dạng #RRGGBB');
  if (!name?.trim()) fail(400, 'Tên màu không được rỗng');
  if (byId.color(hex)) fail(409, 'Mã màu đã tồn tại');
  db.colors.push({ colorId: hex, name: name.trim() });
  save();
}

/** /api/staff/categories */
export async function renameColor(colorId, name) {
  staff();
  const color = db.colors.find((item) => item.colorId.toUpperCase() === colorId.toUpperCase());
  if (!color) fail(404, 'Màu sắc không tồn tại');
  const value = typeof name === 'string' ? name.trim() : '';
  if (!value || value.length > 60) fail(400, 'Nhập tên màu từ 1 đến 60 ký tự');
  color.name = value;
  save();
  return { ...color };
}

export async function listCategoriesAdmin() { staff(); return [...db.categories]; }
export async function listCategoryProductPage(categoryId, { brand = '', status = 'all', page = 0 } = {}) {
  staff();
  const category = byId.category(categoryId);
  if (!category) fail(404, 'Không tìm thấy loại sản phẩm');
  const catalog = db.products.filter((product) => product.categoryId === categoryId);
  const normalizeBrand = (name) => name?.trim().toLocaleLowerCase('vi') ?? '';
  const brands = new Map();
  const counts = { all: 0, selling: 0, stopped: 0, draft: 0 };
  const matching = [];
  for (const product of catalog) {
    const key = normalizeBrand(product.brand);
    if (key && !brands.has(key)) brands.set(key, product.brand.trim());
    if (brand && key !== brand) continue;
    const state = product.expectedImageCount != null ? 'draft'
      : product.status && category.status ? 'selling' : 'stopped';
    counts.all += 1;
    counts[state] += 1;
    if (status === 'all' || status === state) matching.push(product);
  }
  matching.sort((a, b) => a.productName.localeCompare(b.productName, 'vi') || a.productId.localeCompare(b.productId));
  const start = Number(page) * 10;
  return {
    total: catalog.length,
    counts,
    brands: [...brands].map(([key, label]) => ({ key, label })).sort((a, b) => a.label.localeCompare(b.label, 'vi')),
    products: matching.slice(start, start + 10).map(({ productId, productName, brand, status, stopSellingReason, expectedImageCount }) =>
      ({ productId, productName, brand, status, stopSellingReason, expectedImageCount })),
    nextPage: start + 10 < matching.length ? Number(page) + 1 : null,
  };
}

export async function updateCategoryProductStatuses(categoryId, payload) {
  staff();
  const category = byId.category(categoryId);
  if (!category) fail(404, 'Không tìm thấy loại sản phẩm');
  if (payload.status && !category.status) fail(400, 'Loại sản phẩm đang ngừng kinh doanh');
  const reason = payload.reason?.trim();
  if (!payload.status && !reason) fail(400, 'Vui lòng nhập lý do ngừng bán');
  const ids = new Set(payload.productIds ?? []);
  const excluded = new Set(payload.excludedProductIds ?? []);
  const matching = db.products.filter((product) => {
    if (product.categoryId !== categoryId || product.expectedImageCount != null) return false;
    if (!payload.allMatching) return ids.has(product.productId);
    if (payload.brand && product.brand?.trim().toLocaleLowerCase('vi') !== payload.brand) return false;
    const state = product.status && category.status ? 'selling' : 'stopped';
    return payload.filterStatus === 'all' || payload.filterStatus === state;
  });
  const selected = payload.allMatching ? matching.filter(({ productId }) => !excluded.has(productId)) : matching;
  if (!selected.length || (payload.allMatching && matching.length - selected.length !== excluded.size)
      || selected.length !== (payload.allMatching ? payload.expectedCount : ids.size)) {
    fail(409, 'Kết quả lọc đã thay đổi. Hãy tải lại danh sách rồi chọn lại');
  }
  let updated = 0;
  for (const product of selected) {
    if (product.status === payload.status) continue;
    product.status = payload.status;
    product.stopSellingReason = payload.status ? null : reason;
    updated += 1;
  }
  save();
  return { updated };
}

export async function saveCategory(c) {
  staff();
  if (!c.categoryName?.trim()) fail(400, 'Tên loại không được rỗng');
  if (db.categories.some((x) => x.categoryName.toLowerCase() === c.categoryName.trim().toLowerCase() && x.categoryId !== c.categoryId)) fail(409, 'Tên loại sản phẩm đã tồn tại');
  if (!(Number(c.packagingCost) >= 0)) fail(400, 'Chi phí đóng gói không hợp lệ');
  const fields = { categoryName: c.categoryName.trim(), description: c.description, packagingCost: Number(c.packagingCost) };
  let category = c.categoryId ? byId.category(c.categoryId) : null;
  if (c.categoryId && !category) fail(404, 'Không tìm thấy loại sản phẩm');
  if (category) {
    Object.assign(category, fields, { status: c.status ?? category.status });
  } else {
    const max = Math.max(0, ...db.categories.map((x) => Number(x.categoryId.slice(3))));
    category = { categoryId: 'CAT' + String(max + 1).padStart(3, '0'), ...fields, status: true };
    db.categories.push(category);
  }
  save();
  return category;
}
/** /api/staff/ship-costs */
export async function listShipCostsAdmin() { staff(); return [...db.shipCosts].sort((a, b) => a.city.localeCompare(b.city, 'vi')); }
export async function updateShipCost(id, priceShip) {
  staff();
  const n = Number(priceShip);
  if (!Number.isInteger(n) || n < 0) fail(400, 'Phí vận chuyển phải là số nguyên không âm');
  db.shipCosts.find((s) => s.shipCostId === id).priceShip = n;
  save();
}

// ======================= KHUYẾN MÃI (UC29) =======================
// Trả đúng PromotionResponse của backend: phạm vi là brands / categoryIds / productIds
export function toPromotionResponse(p) {
  return {
    promotionId: p.promotionId, name: p.name, description: p.description ?? null, applyType: p.applyType,
    code: p.code ?? null, discountType: p.discountType, discountValue: p.discountValue,
    minOrderValue: p.minOrderValue ?? 0, maxDiscountValue: p.maxDiscountValue ?? 0,
    startDate: p.startDate, endDate: p.endDate, status: !!p.status,
    customerId: p.customerId ?? null, maxOrderUsage: p.maxOrderUsage ?? null,
    brands: db.promotionBrands.filter((x) => x.promotionId === p.promotionId).map((x) => x.brand),
    categoryIds: db.promotionCategories.filter((x) => x.promotionId === p.promotionId).map((x) => x.categoryId),
    productIds: db.promotionProducts.filter((x) => x.promotionId === p.promotionId).map((x) => x.productId),
  };
}
/** GET /api/staff/promotions – mọi KM công khai (trừ mã mẫu); lọc ở giao diện */
export async function listPromotions() {
  staff();
  return db.promotions.filter((p) => !p.customerId && p.code !== 'KM00000000').map(toPromotionResponse);
}
/** GET /api/staff/promotions/{id} */
export async function getPromotion(id) {
  staff();
  const p = byId.promotion(id);
  if (!p) fail(404, 'Không tìm thấy khuyến mãi');
  return toPromotionResponse(p);
}
export function validatePromotion(p) {
  if (!p.name?.trim()) fail(400, 'Tên khuyến mãi không được rỗng');
  if (!p.applyType) fail(400, 'Loại áp dụng khuyến mãi không hợp lệ');
  if (!p.discountType) fail(400, 'Loại giảm giá không hợp lệ');
  const v = Number(p.discountValue);
  if (!(v > 0)) fail(400, 'Giá trị giảm phải lớn hơn 0');
  if (p.discountType === 'PERCENT' && v > 100) fail(400, 'Phần trăm giảm không được vượt quá 100');
  if (!p.startDate) fail(400, 'Ngày bắt đầu không được rỗng');
  if (!p.endDate || p.endDate < p.startDate) fail(400, 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu');
  if (p.maxOrderUsage != null && p.applyType !== 'PRODUCT' && Number(p.maxOrderUsage) < 1) fail(400, 'Số lượt sử dụng tối đa phải lớn hơn hoặc bằng 1');
  if (p.code && (!/^[A-Z0-9]{4,20}$/.test(p.code) || p.code === 'KM00000000')) fail(400, 'Mã giảm giá không hợp lệ');
}
/** POST /api/staff/promotions | PUT /api/staff/promotions/{id}  (body = PromotionRequest) */
export async function savePromotion(p) {
  staff();
  let promo = p.promotionId ? byId.promotion(p.promotionId) : null;
  if (p.promotionId && !promo) fail(404, 'Không tìm thấy khuyến mãi');
  if (promo && (promo.customerId || promo.code === 'KM00000000')) fail(403, 'Chỉ Admin được sửa mã bồi thường và mã mẫu');
  if (promo && p.applyType && p.applyType !== promo.applyType) fail(409, 'Không được đổi loại áp dụng của khuyến mãi đã tạo, vui lòng tạo khuyến mãi mới');
  validatePromotion(p);
  const code = (p.code || '').trim().toUpperCase();
  if (promo && p.applyType !== 'PRODUCT' && !code) fail(400, 'Mã giảm giá không được rỗng đối với khuyến mãi đơn hàng/vận chuyển');
  if (p.applyType !== 'PRODUCT' && code && db.promotions.some((x) => x.code === code && x.promotionId !== p.promotionId)) fail(409, 'Mã giảm giá đã tồn tại');
  const fields = {
    name: p.name.trim(), description: p.description?.trim() || null, applyType: p.applyType,
    code: p.applyType === 'PRODUCT' ? null : (code || genCode()), discountType: p.discountType,
    discountValue: Number(p.discountValue), minOrderValue: Number(p.minOrderValue) || 0, maxDiscountValue: Number(p.maxDiscountValue) || 0,
    startDate: p.startDate, endDate: p.endDate,
    status: p.status ?? (promo ? promo.status : true),
    maxOrderUsage: p.applyType === 'PRODUCT' ? null : (p.maxOrderUsage == null ? null : Number(p.maxOrderUsage)),
  };
  if (promo) Object.assign(promo, fields);
  else { promo = { promotionId: genId('PRM'), customerId: null, ...fields }; db.promotions.push(promo); }
  const id = promo.promotionId;
  const isProduct = p.applyType === 'PRODUCT';
  db.promotionBrands = db.promotionBrands.filter((x) => x.promotionId !== id).concat(isProduct ? (p.brands || []).map((brand) => ({ promotionId: id, brand })) : []);
  db.promotionCategories = db.promotionCategories.filter((x) => x.promotionId !== id).concat(isProduct ? (p.categoryIds || []).map((categoryId) => ({ promotionId: id, categoryId })) : []);
  db.promotionProducts = db.promotionProducts.filter((x) => x.promotionId !== id).concat(isProduct ? (p.productIds || []).map((productId) => ({ promotionId: id, productId })) : []);
  save();
  return toPromotionResponse(promo);
}

// ======================= KHÁCH HÀNG (UC30) =======================
export async function listCustomers(f = {}) {
  staff();
  let list = db.users.filter((u) => u.role === 'CUSTOMER');
  if (f.status === 'active') list = list.filter((u) => u.status && !u.pendingLock);
  if (f.status === 'locked') list = list.filter((u) => !u.status);
  if (f.status === 'pending') list = list.filter((u) => u.pendingLock);
  const kw = (f.keyword || '').toLowerCase();
  if (kw) list = list.filter((u) => u.fullName.toLowerCase().includes(kw) || u.email.toLowerCase().includes(kw) || (u.phone || '').includes(kw));
  return list.map((u) => {
    const os = db.orders.filter((o) => o.customerId === u.userId);
    return { ...toUserResponse(u), orderCount: os.length, failedCount: os.filter((o) => o.orderStatus === 'DELIVERY_FAILED').length, spent: os.filter((o) => o.orderStatus === 'COMPLETED').reduce((s, o) => s + o.totalAmount, 0) };
  });
}
export async function getCustomer(id) {
  staff();
  const u = byId.user(id);
  if (!u || u.role !== 'CUSTOMER') fail(404, 'Không tìm thấy khách hàng');
  const orders = db.orders.filter((o) => o.customerId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(orderView);
  return { ...toUserResponse(u), orders, failedCount: orders.filter((o) => o.orderStatus === 'DELIVERY_FAILED').length };
}
/** POST /api/staff/customers/{id}/lock  body: { reason } */
export async function lockUser(id, reason) {
  staff();
  if (!reason?.trim()) fail(400, 'Khóa thủ công phải ghi lý do');
  Object.assign(byId.user(id), { status: false, lockedDate: todayStr(), lockedReason: reason.trim() });
  save();
}
/** POST /api/staff/customers/{id}/unlock */
export async function unlockUser(id) {
  staff();
  Object.assign(byId.user(id), { status: true, pendingLock: false, lockedDate: null, lockedReason: null });
  save();
}

export { toDate };
