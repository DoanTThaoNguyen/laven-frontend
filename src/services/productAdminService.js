// [TV1] Quản lý loại sản phẩm, sản phẩm, biến thể, màu, tồn kho, phí vận chuyển: UC17–UC20
// Endpoint: /api/staff/products, /variants, /stocks, /colors, /categories, /ship-costs
import http, { USE_MOCK } from '../api/http.js';
import { queryClient } from '../lib/queryClient.js';

const invalidate = (...keys) => (typeof queryClient === 'undefined'
  ? Promise.resolve()
  : Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey }))));
const withInvalidation = (promise, ...keys) => promise.then(async (result) => {
  await invalidate(...keys);
  return result;
});

function todayProductPrefix() {
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  return 'PRO' + ['year', 'month', 'day'].map((type) => date.find((part) => part.type === type).value).join('');
}

// ---------- Sản phẩm, biến thể, tồn kho, màu ----------
export async function listProductsAdmin({ category, status, ...filters } = {}) {
  const todayPrefix = status === 'today' ? todayProductPrefix() : undefined;
  const products = await http.get('/api/staff/products', {
    params: USE_MOCK ? { ...filters, category, status: status === 'draft' ? 'off' : status }
      : { ...filters, productId: todayPrefix ?? filters.productId, categoryId: category, status: status && status !== 'today' ? ['on', 'low-stock'].includes(status) : undefined, lowStock: status === 'low-stock' || undefined },
  });
  if (todayPrefix) return products.filter((product) => product.productId.startsWith(todayPrefix));
  if (status === 'draft') return products.filter((p) => p.expectedImageCount != null);
  if (status === 'off') return products.filter((p) => p.expectedImageCount == null);
  return products;
}

export async function listProductsAdminPage({ keyword, category, status, page = 0 } = {}) {
  const comingSoon = status === 'coming-soon' ? true : status === 'on' ? false : undefined;
  const result = await http.get('/api/staff/products/page', {
    params: {
      keyword: keyword || undefined, categoryId: category || undefined, page,
      status: status === 'off' ? false : status === 'on' || comingSoon ? true : undefined,
      comingSoon,
      lowStock: status === 'low-stock' || undefined,
      productIdPrefix: status === 'today' ? todayProductPrefix() : undefined,
    },
  });
  if (comingSoon !== undefined && result.products.some((product) => product.status !== true || product.comingSoon !== comingSoon)) {
    throw new Error('Máy chủ trả sai trạng thái sản phẩm. Hãy khởi động lại backend LAVEN rồi bấm Tải lại.');
  }
  return result;
}
export const getProductAdmin = (id) => http.get(`/api/staff/products/${id}`);
export const saveProduct = ({ productId, categoryId, ...body }) => {
  const product = USE_MOCK ? { ...body, categoryId } : { ...body, category: { categoryId } };
  const req = productId ? http.put(`/api/staff/products/${productId}`, product) : http.post('/api/staff/products', product);
  return withInvalidation(req, ['staff', 'products'], ['public', 'products'], ['public', 'filter-options'], ...(productId ? [['public', 'product', productId]] : []));
};
export const setProductStatus = (id, status, reason) => withInvalidation(
  USE_MOCK || status
    ? http.put(`/api/staff/products/${id}/status`, { status, reason })
    : http.delete(`/api/staff/products/${id}`, { params: { reason } }),
  ['staff', 'products'], ['public', 'products'], ['public', 'filter-options'], ['public', 'product', id],
);
export const saveVariant = (productId, { variantId, size, ...specs }) => {
  const body = { size: size.trim(), originalPrice: Number(specs.originalPrice), ...Object.fromEntries(['weight', 'capacity', 'length', 'width', 'height']
    .map((key) => [key, specs[key] === '' || specs[key] == null ? null : Number(specs[key])])) };
  const req = variantId ? http.put(`/api/staff/variants/${variantId}`, body) : http.post(`/api/staff/products/${productId}/variants`, body);
  return withInvalidation(req, ['staff', 'products'], ['public', 'products'], ['public', 'filter-options'], ['public', 'product', productId]);
};
export function setStock(variantId, colorId, stock, currentStock, imageUrl) {
  if (stock === '' || !Number.isInteger(Number(stock)) || Number(stock) < 0 || Number(stock) > 2147483647) {
    throw new Error('Tồn kho phải là số nguyên từ 0 đến 2.147.483.647.');
  }
  const req = USE_MOCK
    ? http.put('/api/staff/stocks', { variantId, colorId, stock, imageUrl })
    : (() => {
        const path = `/api/staff/stocks/${encodeURIComponent(variantId)}/${encodeURIComponent(colorId)}`;
        return currentStock == null
          ? http.post(path, null, { params: { quantity: Number(stock), imageUrl } })
          : http.post(path + '/adjustment', null, { params: { delta: Number(stock) - currentStock } });
      })();
  return withInvalidation(req, ['staff', 'stocks'], ['staff', 'dashboard'], ['staff', 'products'], ['public', 'products'], ['public', 'product']);
}
export const listColors = () => http.get('/api/staff/colors');
export const updateStockImage = (variantId, colorId, imageUrl) => withInvalidation(
  http.put(`/api/staff/stocks/${encodeURIComponent(variantId)}/${encodeURIComponent(colorId)}/image`, { imageUrl }),
  ['staff', 'stocks'], ['public', 'product'],
);
export const createColor = (colorId, name) => withInvalidation(
  http.post('/api/staff/colors', { colorId, name }),
  ['staff', 'colors'], ['public', 'filter-options'], ['staff', 'stocks'],
);
export const renameColor = (colorId, name) => withInvalidation(
  http.put(`/api/staff/colors/${encodeURIComponent(colorId)}`, { name }),
  ['staff', 'colors'], ['public', 'filter-options'], ['staff', 'stocks'],
);

const draftPath = (id) => `/api/staff/products/${encodeURIComponent(id)}`;
export const createProductDraft = (body) => withInvalidation(http.post('/api/staff/products/drafts', body), ['staff', 'products']);
export const publishProductDraft = (id) => withInvalidation(
  http.post(draftPath(id) + '/publish'),
  ['staff', 'products'], ['public', 'products'], ['public', 'filter-options'], ['public', 'product', id],
);
export const getStaffProductImages = (id) => http.get(draftPath(id) + '/images');
export const getStaffProductVariants = (id) => http.get(draftPath(id) + '/variants');
export const getStaffProductStocks = (id) => http.get('/api/staff/stocks', { params: { productId: id } });
export const saveStaffProductImage = (id, image) => withInvalidation(
  http.post(draftPath(id) + '/images', image),
  ['public', 'product', id], ['staff', 'products'], ['public', 'products'],
);
export const setStaffProductCover = (id, imageId) => withInvalidation(
  http.put(draftPath(id) + `/images/${encodeURIComponent(imageId)}/cover`),
  ['public', 'product', id], ['staff', 'products'], ['public', 'products'],
);
export const deleteStaffProductImage = (imageId) => withInvalidation(
  http.delete(`/api/staff/images/${encodeURIComponent(imageId)}`),
  ['public', 'product'], ['staff', 'products'], ['public', 'products'],
);

export async function uploadProductImage(id, file, displayOrder) {
  if (USE_MOCK) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Không đọc được file ảnh.'));
      reader.readAsDataURL(file);
    });
  }
  const upload = await http.post(draftPath(id) + '/images/upload-signature', null, { params: { displayOrder } });
  const form = new FormData();
  for (const [key, value] of Object.entries({
    file, api_key: upload.apiKey, timestamp: upload.timestamp, public_id: upload.publicId, signature: upload.signature,
  })) form.append(key, value);
  if (upload.assetFolder) form.append('asset_folder', upload.assetFolder);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(upload.cloudName)}/image/upload`, {
    method: 'POST', body: form, signal: AbortSignal.timeout(60000),
  });
  const body = await response.json();
  if (!response.ok || !body.secure_url) throw new Error(body.error?.message || 'Không tải được ảnh lên Cloudinary.');
  return body.secure_url;
}

// ---------- Loại sản phẩm, phí vận chuyển ----------
export const listCategoriesAdmin = () => http.get('/api/staff/categories');
export const listCategoryProductPage = (id, params) =>
  http.get('/api/staff/categories/' + encodeURIComponent(id) + '/products', { params });
export const updateCategoryProductStatuses = (id, body) => withInvalidation(
  http.post('/api/staff/categories/' + encodeURIComponent(id) + '/products/status', body),
  ['staff', 'category', id], ['staff', 'categories'], ['public', 'categories'], ['staff', 'products'], ['public', 'products'], ['public', 'filter-options'],
);
export const saveCategory = ({ categoryId, status, ...body }) => withInvalidation(
  categoryId
    ? http.put('/api/staff/categories/' + encodeURIComponent(categoryId), { ...body, status }, { params: { status } })
    : http.post('/api/staff/categories', body),
  ['staff', 'categories'], ['public', 'categories'], ['public', 'products'], ['public', 'filter-options'],
);
export const listShipCostsAdmin = () => http.get('/api/staff/ship-costs');
export const updateShipCost = (id, priceShip, city) => withInvalidation(
  http.put(`/api/staff/ship-costs/${id}`, { priceShip, city }),
  ['staff', 'ship-costs'], ['public', 'ship-costs'],
);

export const patchStaffProduct = (id, changes) => withInvalidation(
  http.post(draftPath(id) + '/changes', changes),
  ['staff', 'products'], ['public', 'products'], ['public', 'filter-options'], ['public', 'product', id],
);
export const clearStaffProductCover = (id) => withInvalidation(
  http.delete(draftPath(id) + '/images/cover'),
  ['public', 'product', id], ['staff', 'products'], ['public', 'products'],
);
export const replaceStaffProductImage = (imageId, body) => withInvalidation(
  http.put('/api/staff/images/' + encodeURIComponent(imageId), body),
  ['public', 'product'], ['staff', 'products'], ['public', 'products'],
);

const importPath = '/api/staff/products/import';
export const getProductImportTemplate = (format) => http.get(importPath + '/template', { params: { format }, responseType: 'blob' });
export const previewProductImport = (file) => {
  const form = new FormData();
  form.append('file', file);
  return http.post(importPath + '/preview', form);
};
export const validateProductImport = (rows) => http.post(importPath + '/validate', { rows });
