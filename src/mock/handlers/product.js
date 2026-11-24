// Nhóm API Sản phẩm công khai (phần TV1): UC01, UC02
import { db, fail, byId, productView } from '../store.js';

/** Sản phẩm đang bán, thuộc danh mục đang hoạt động (quy trình 5 bước 2) */
function visibleProducts() {
  return db.products.filter((p) => p.status && byId.category(p.categoryId)?.status);
}

/**
 * GET /api/public/products?keyword=&category=&brand=&minPrice=&maxPrice=&color=&size=&material=
 * sort: newest | price_asc | price_desc | discount (sort chỉ để giao diện, chưa có trong tài liệu)
 */
export async function getProducts(f = {}) {
  let list = visibleProducts().map(productView);
  const kw = (f.keyword || '').trim().toLowerCase();
  if (kw) list = list.filter((p) => p.displayName.toLowerCase().includes(kw));
  if (f.category) list = list.filter((p) => p.categoryId === f.category);
  if (f.brand) list = list.filter((p) => p.brand === f.brand);
  if (f.material) list = list.filter((p) => p.material === f.material);
  if (f.minPrice) list = list.filter((p) => p.finalPrice >= Number(f.minPrice));
  if (f.maxPrice) list = list.filter((p) => p.finalPrice <= Number(f.maxPrice));
  if (f.color) list = list.filter((p) => p.colors.some((c) => c.colorId === f.color));
  if (f.size) list = list.filter((p) => p.variants.some((v) => v.size === f.size));
  if (f.onSale) list = list.filter((p) => p.discount > 0);
  const sorters = {
    price_asc: (a, b) => a.finalPrice - b.finalPrice,
    price_desc: (a, b) => b.finalPrice - a.finalPrice,
    discount: (a, b) => b.discount - a.discount,
    newest: (a, b) => b.productId.localeCompare(a.productId),
  };
  list.sort(sorters[f.sort] || sorters.newest);
  return list;
}

/** GET /api/public/products/{id} */
export async function getProduct(id) {
  const p = byId.product(id);
  if (!p || !p.status) fail(404, 'Không tìm thấy sản phẩm hoặc sản phẩm đã ngừng bán');
  return productView(p);
}

/** GET /api/public/categories */
export async function getCategories() {
  return db.categories.filter((c) => c.status);
}

/** GET /api/public/ship-costs */
export async function getShipCosts() {
  return [...db.shipCosts].sort((a, b) => a.city.localeCompare(b.city, 'vi'));
}

/** Dữ liệu cho bộ lọc (giao diện tự tổng hợp; backend có thể trả sẵn) */
export async function getFilterOptions() {
  const ps = visibleProducts();
  const vids = new Set(db.variants.filter((v) => ps.some((p) => p.productId === v.productId)).map((v) => v.variantId));
  const colorIds = new Set(db.colorStocks.filter((s) => vids.has(s.variantId)).map((s) => s.colorId));
  const distinct = (key) => [...new Set(ps.map((product) => product[key]?.trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
  return {
    brands: [...new Set(ps.map((p) => p.brand))].sort(),
    maxCatalogPrice: ps.reduce((max, product) => Math.max(max, productView(product).finalPrice ?? 0), 0),
    materials: [...new Set(ps.map((p) => p.material))].sort(),
    warranties: distinct('warranty'),
    waterResistances: distinct('waterResistance'),
    wheels: distinct('wheel'),
    zippers: distinct('zipper'),
    sizes: [...new Set(db.variants.filter((v) => vids.has(v.variantId)).map((v) => v.size))]
      .sort((a, b) => parseFloat(a) - parseFloat(b) || a.localeCompare(b)),
    colors: db.colors.filter((c) => colorIds.has(c.colorId)),
  };
}
