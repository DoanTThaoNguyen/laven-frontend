// [TV1] Quản lý loại sản phẩm, sản phẩm, biến thể, màu, tồn kho, phí vận chuyển: UC17–UC20
// Endpoint: /api/staff/products, /variants, /stocks, /colors, /categories, /ship-costs
import http, { USE_MOCK } from '../api/http.js';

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
  return productId ? http.put(`/api/staff/products/${productId}`, product) : http.post('/api/staff/products', product);
};
export const setProductStatus = (id, status, reason) => USE_MOCK || status
  ? http.put(`/api/staff/products/${id}/status`, { status, reason })
  : http.delete(`/api/staff/products/${id}`, { params: { reason } });
export const saveVariant = (productId, { variantId, size, ...specs }) => {
  const body = { size: size.trim(), originalPrice: Number(specs.originalPrice), ...Object.fromEntries(['weight', 'capacity', 'length', 'width', 'height']
    .map((key) => [key, specs[key] === '' || specs[key] == null ? null : Number(specs[key])])) };
  return variantId ? http.put(`/api/staff/variants/${variantId}`, body) : http.post(`/api/staff/products/${productId}/variants`, body);
};
export function setStock(variantId, colorId, stock, currentStock, imageUrl) {
  if (stock === '' || !Number.isInteger(Number(stock)) || Number(stock) < 0 || Number(stock) > 2147483647) {
    throw new Error('Tồn kho phải là số nguyên từ 0 đến 2.147.483.647.');
  }
  if (USE_MOCK) return http.put('/api/staff/stocks', { variantId, colorId, stock, imageUrl });
  const path = `/api/staff/stocks/${encodeURIComponent(variantId)}/${encodeURIComponent(colorId)}`;
  return currentStock == null
    ? http.post(path, null, { params: { quantity: Number(stock), imageUrl } })
    : http.post(path + '/adjustment', null, { params: { delta: Number(stock) - currentStock } });
}
export const listColors = () => http.get('/api/staff/colors');
export const updateStockImage = (variantId, colorId, imageUrl) => http.put(
  `/api/staff/stocks/${encodeURIComponent(variantId)}/${encodeURIComponent(colorId)}/image`, { imageUrl },
);
export const createColor = (colorId, name) => http.post('/api/staff/colors', { colorId, name });
export const renameColor = (colorId, name) => http.put(`/api/staff/colors/${encodeURIComponent(colorId)}`, { name });

const draftPath = (id) => `/api/staff/products/${encodeURIComponent(id)}`;
export const createProductDraft = (body) => http.post('/api/staff/products/drafts', body);
export const publishProductDraft = (id) => http.post(draftPath(id) + '/publish');
export const getStaffProductImages = (id) => http.get(draftPath(id) + '/images');
export const getStaffProductVariants = (id) => http.get(draftPath(id) + '/variants');
export const getStaffProductStocks = (id) => http.get('/api/staff/stocks', { params: { productId: id } });
export const saveStaffProductImage = (id, image) => http.post(draftPath(id) + '/images', image);
export const setStaffProductCover = (id, imageId) => http.put(draftPath(id) + `/images/${encodeURIComponent(imageId)}/cover`);
export const deleteStaffProductImage = (imageId) => http.delete(`/api/staff/images/${encodeURIComponent(imageId)}`);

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
export const updateCategoryProductStatuses = (id, body) =>
  http.post('/api/staff/categories/' + encodeURIComponent(id) + '/products/status', body);
export const saveCategory = ({ categoryId, status, ...body }) => categoryId
  ? http.put('/api/staff/categories/' + encodeURIComponent(categoryId), { ...body, status }, { params: { status } })
  : http.post('/api/staff/categories', body);
export const listShipCostsAdmin = () => http.get('/api/staff/ship-costs');
export const updateShipCost = (id, priceShip, city) => http.put(`/api/staff/ship-costs/${id}`, { priceShip, city });

export const patchStaffProduct = (id, changes) => http.post(draftPath(id) + '/changes', changes);
export const clearStaffProductCover = (id) => http.delete(draftPath(id) + '/images/cover');
export const replaceStaffProductImage = (imageId, body) => http.put('/api/staff/images/' + encodeURIComponent(imageId), body);

const importPath = '/api/staff/products/import';
export const getProductImportTemplate = (format) => http.get(importPath + '/template', { params: { format }, responseType: 'blob' });
export const previewProductImport = (file) => {
  const form = new FormData();
  form.append('file', file);
  return http.post(importPath + '/preview', form);
};
export const validateProductImport = (rows) => http.post(importPath + '/validate', { rows });
