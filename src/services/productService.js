// [TV1] Sản phẩm công khai (không cần đăng nhập): UC01, UC02
import http, { USE_MOCK } from '../api/http.js';
import { resolveCatalogCategory } from '../utils/catalogCategories.js';

const pendingImages = new Map();

export function getProductImages(id) {
  if (!pendingImages.has(id)) {
    const request = http.get(`/api/public/products/${encodeURIComponent(id)}/images`)
      .finally(() => pendingImages.delete(id));
    pendingImages.set(id, request);
  }
  return pendingImages.get(id);
}

function presentProduct(product) {
  if (!product) return product;
  return {
    ...product,
    categoryName: product.categoryName ?? product.category?.categoryName,
    displayName: product.displayName ?? product.productDisplayName ?? [product.brand, product.productName].filter(Boolean).join(' '),
    images: product.images ?? product.productImages,
    colors: product.colors ?? [],
    finalPrice: product.finalPrice ?? product.salePrice,
  };
}

/** params: { keyword, category, brand, minPrice, maxPrice, color, size, material, onSale, sort } */
export async function getProducts(params = {}) {
  const { category, color, onSale, sort, ...filters } = params;
  const categoryIds = category ? resolveCatalogCategory(category, await getCategories()).ids : [undefined];
  const lists = await Promise.all(categoryIds.map((categoryId) => http.get('/api/public/products', {
    params: USE_MOCK ? { ...params, category: categoryId } : { ...filters, categoryId, colorId: color },
  })));
  const products = lists.flat().map(presentProduct);
  const matching = onSale && !USE_MOCK ? products.filter(({ discount }) => discount > 0) : products;
  const sorters = {
    price_asc: (a, b) => a.finalPrice - b.finalPrice,
    price_desc: (a, b) => b.finalPrice - a.finalPrice,
    discount: (a, b) => (b.discount ?? 0) - (a.discount ?? 0),
    newest: (a, b) => b.productId.localeCompare(a.productId),
  };
  return matching.sort(sorters[sort] ?? sorters.newest);
}

export async function getProduct(id) {
  const path = `/api/public/products/${encodeURIComponent(id)}`;
  if (USE_MOCK) return presentProduct(await http.get(path));

  const [product, variants, stocks, images] = await Promise.all([
    http.get(path), http.get(path + '/variants'), http.get(path + '/stocks'), getProductImages(id),
  ]);
  const colorsByVariant = new Map();
  const colors = new Map();
  for (const { id: key, color, stock } of stocks) {
    const entry = { ...color, colorId: color.colorId ?? key.colorId, stock };
    if (!colorsByVariant.has(key.variantId)) colorsByVariant.set(key.variantId, []);
    colorsByVariant.get(key.variantId).push(entry);
    colors.set(entry.colorId, entry);
  }
  return presentProduct({
    ...product, images, colors: [...colors.values()],
    variants: variants.map((variant) => ({ ...variant, colors: colorsByVariant.get(variant.variantId) ?? [] })),
    totalStock: stocks.reduce((total, row) => total + row.stock, 0),
  });
}

let pendingCategories;
export function getCategories() {
  pendingCategories ??= http.get('/api/public/categories').finally(() => { pendingCategories = undefined; });
  return pendingCategories;
}
export const getShipCosts = () => http.get('/api/public/ship-costs');

export async function getFilterOptions() {
  if (USE_MOCK) return http.get('/api/public/filter-options');
  const [products, colors, variants] = await Promise.all([
    http.get('/api/public/products'), http.get('/api/public/colors'), http.get('/api/public/variants'),
  ]);
  const distinct = (rows, field) => [...new Set(rows.map((row) => row[field]).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
  return { brands: distinct(products, 'brand'), materials: distinct(products, 'material'), colors, sizes: distinct(variants, 'size') };
}
