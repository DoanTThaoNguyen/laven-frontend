// [TV1] Sản phẩm công khai (không cần đăng nhập): UC01, UC02
import http, { USE_MOCK } from '../api/http.js';
import { resolveCatalogCategory } from '../utils/catalogCategories.js';
import { filterValues } from '../utils/catalogFilterValues.js';

const pendingImages = new Map();
const pendingProductDetails = new Map();
const pendingCatalogPages = new Map();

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
    imagesResolved: true,
    categoryName: product.categoryName ?? product.category?.categoryName,
    displayName: product.displayName ?? product.productDisplayName ?? [product.brand, product.productName].filter(Boolean).join(' '),
    images: product.images ?? product.productImages,
    colors: product.colors ?? [],
    salePrice: product.salePrice ?? product.minSalePrice,
    finalPrice: product.finalPrice ?? product.salePrice ?? product.minSalePrice,
  };
}

/** params: { keyword, category, brand, minPrice, maxPrice, color, size, material, onSale, sort } */
export async function getProducts(params = {}) {
  if (!USE_MOCK) return (await getProductsPage(params)).products;
  const { category, color, size, brand, material, onSale, sort, warranty, waterResistance, wheel, zipper, ...filters } = params;
  const categoryIds = category ? resolveCatalogCategory(category, await getCategories()).ids : [undefined];
  const dimensions = [[USE_MOCK ? 'color' : 'colorId', filterValues(color)], ['size', filterValues(size)]]
    .filter(([, values]) => values.length);
  const requestGroups = dimensions.length ? dimensions.map(([key, values]) => values.map((value) => ({ [key]: value }))) : [[{}]];
  const matchesByGroup = await Promise.all(requestGroups.map(async (choices) => {
    const lists = await Promise.all(categoryIds.flatMap((categoryId) => choices.map((choice) => http.get('/api/public/products', {
      params: { ...filters, ...choice, ...(USE_MOCK ? { category: categoryId, onSale, sort } : { categoryId }) },
    }))));
    return new Map(lists.flat().map((product) => [product.productId, product]));
  }));
  const products = [...matchesByGroup[0].values()]
    .filter((product) => matchesByGroup.every((group) => group.has(product.productId))).map(presentProduct);
  const specs = Object.entries({ brand, material, warranty, waterResistance, wheel, zipper })
    .map(([field, value]) => [field, filterValues(value)]).filter(([, values]) => values.length);
  const matching = products.filter((product) => (!onSale || USE_MOCK || product.discount > 0)
    && specs.every(([field, values]) => values.some((value) => product[field]?.trim().toLowerCase() === value.trim().toLowerCase())));
  const sorters = {
    price_asc: (a, b) => a.finalPrice - b.finalPrice,
    price_desc: (a, b) => b.finalPrice - a.finalPrice,
    discount: (a, b) => (b.discount ?? 0) - (a.discount ?? 0),
    newest: (a, b) => b.productId.localeCompare(a.productId),
  };
  return matching.sort(sorters[sort] ?? sorters.newest);
}

export function getProduct(id) {
  if (!pendingProductDetails.has(id)) {
    pendingProductDetails.set(id, loadProduct(id).finally(() => pendingProductDetails.delete(id)));
  }
  return pendingProductDetails.get(id);
}

async function loadProduct(id) {
  const path = `/api/public/products/${encodeURIComponent(id)}`;
  if (USE_MOCK) return presentProduct(await http.get(path));

  const [product, variants, stocks, images] = await Promise.all([
    http.get(path), http.get(path + '/variants'), http.get(path + '/stocks'), getProductImages(id),
  ]);
  const colorsByVariant = new Map();
  const colors = new Map();
  for (const { id: key, color, stock, imageUrl } of stocks) {
    const entry = { ...color, colorId: color.colorId ?? key.colorId, stock, imageUrl };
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

export async function getFeaturedProducts(category) {
  if (USE_MOCK) {
    const products = await getProducts({ category, sort: 'newest' });
    const { db } = await import('../mock/store.js');
    const completed = new Set(db.orders.filter(({ orderStatus }) => orderStatus === 'COMPLETED').map(({ orderId }) => orderId));
    const variants = new Map(db.variants.map(({ variantId, productId }) => [variantId, productId]));
    const sold = new Map();
    for (const { orderId, variantId, quantity } of db.orderDetails) {
      if (!completed.has(orderId)) continue;
      const id = variants.get(variantId);
      sold.set(id, (sold.get(id) ?? 0) + quantity);
    }
    return products.filter((product) => product.totalStock > 0)
      .sort((a, b) => a.productName.localeCompare(b.productName, 'vi') || a.productId.localeCompare(b.productId))
      .slice(0, 5).map((product) => ({
      ...product, soldCount: sold.get(product.productId) ?? 0,
      score: 0, viewCount: 0, addToCartCount: 0, purchaseCount: 0,
      featuredSize: product.variants?.find((variant) => variant.colors?.some((color) => color.stock > 0))?.size,
    }));
  }
  const ids = category ? resolveCatalogCategory(category, await getCategories()).ids : [undefined];
  const lists = await Promise.all(ids.map((categoryId) => http.get('/api/public/products/featured', { params: { categoryId } })));
  const ranked = lists.length === 1 ? lists[0] : lists.flat().sort((a, b) => b.score - a.score
    || a.product.productName.localeCompare(b.product.productName, 'vi')
    || a.product.productId.localeCompare(b.product.productId)).slice(0, 5);
  return ranked.map(({ product, size, score, soldCount, viewCount, addToCartCount, purchaseCount }) => ({
    ...presentProduct(product), featuredSize: size, score, soldCount, viewCount, addToCartCount, purchaseCount,
  }));
}

let pendingCategories;
export function getCategories() {
  pendingCategories ??= http.get('/api/public/categories').finally(() => { pendingCategories = undefined; });
  return pendingCategories;
}
export const getShipCosts = () => http.get('/api/public/ship-costs');

let pendingFilterOptions;
export function getFilterOptions() {
  pendingFilterOptions ??= http.get('/api/public/filter-options').finally(() => { pendingFilterOptions = undefined; });
  return pendingFilterOptions;
}

export async function getProductsPage(params = {}) {
  const { page = 0, pageSize = 20, category, sort, minDiscount, ...filters } = params;
  if (USE_MOCK) {
    const sorted = await getProducts({ category, sort, ...filters });
    const products = sorted.filter((p) => (!filters.comingSoon || (p.comingSoon ?? (p.colors ?? []).length === 0))
      && (!minDiscount || Math.round((p.discount ?? 0) / (p.salePrice || 1) * 100) >= Number(minDiscount)));
    if (sort === 'discount_percent') products.sort((a, b) => (b.discount ?? 0) / (b.salePrice || 1) - (a.discount ?? 0) / (a.salePrice || 1));
    return { products: products.slice(page * pageSize, (page + 1) * pageSize), total: products.length,
      nextPage: (page + 1) * pageSize < products.length ? page + 1 : null };
  }
  const categoryIds = category ? resolveCatalogCategory(category, await getCategories()).ids : [];
  if (category && !categoryIds.length) return { products: [], total: 0, nextPage: null };
  const query = { page, pageSize, sort, categoryIds, keyword: filters.keyword || undefined,
    minPrice: filters.minPrice === '' ? undefined : filters.minPrice, maxPrice: filters.maxPrice === '' ? undefined : filters.maxPrice,
    onSale: Boolean(filters.onSale), comingSoon: filters.comingSoon ? true : undefined, minDiscount: minDiscount || undefined };
  for (const [source, target] of Object.entries({ brand: 'brands', material: 'materials', color: 'colorIds', size: 'sizes',
    warranty: 'warranties', waterResistance: 'waterResistances', wheel: 'wheels', zipper: 'zippers' })) {
    const values = filterValues(filters[source]);
    if (values.length) query[target] = values;
  }
  const key = JSON.stringify(query);
  if (!pendingCatalogPages.has(key)) {
    pendingCatalogPages.set(key, http.get('/api/public/products/page', { params: query, paramsSerializer: { indexes: null } })
      .finally(() => pendingCatalogPages.delete(key)));
  }
  const result = await pendingCatalogPages.get(key);
  if (filters.comingSoon && result.products.some((product) => product.comingSoon === false || product.colors?.length > 0)) {
    throw new Error('Backend chưa áp dụng bộ lọc Sắp ra mắt. Hãy khởi động lại backend LAVEN rồi tải lại trang.');
  }
  return { ...result, products: result.products.map(presentProduct) };
}
