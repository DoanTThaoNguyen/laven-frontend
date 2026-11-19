// [TV1] Quản lý loại sản phẩm, sản phẩm, biến thể, màu, tồn kho, phí vận chuyển: UC17–UC20
// Endpoint: /api/staff/products, /variants, /stocks, /colors, /categories, /ship-costs
import http from '../api/http.js';

// ---------- Sản phẩm, biến thể, tồn kho, màu ----------
export const listProductsAdmin = (params = {}) => http.get('/api/staff/products', { params });
export const getProductAdmin = (id) => http.get(`/api/staff/products/${id}`);
export const saveProduct = ({ productId, ...body }) =>
  (productId ? http.put(`/api/staff/products/${productId}`, body) : http.post('/api/staff/products', body));
export const setProductStatus = (id, status, reason) => http.put(`/api/staff/products/${id}/status`, { status, reason });
export const saveVariant = (productId, { variantId, ...body }) =>
  (variantId ? http.put(`/api/staff/variants/${variantId}`, body) : http.post(`/api/staff/products/${productId}/variants`, body));
export const setStock = (variantId, colorId, stock) => http.put('/api/staff/stocks', { variantId, colorId, stock });
export const listColors = () => http.get('/api/staff/colors');
export const createColor = (colorId, name) => http.post('/api/staff/colors', { colorId, name });

// ---------- Loại sản phẩm, phí vận chuyển ----------
export const listCategoriesAdmin = () => http.get('/api/staff/categories');
export const saveCategory = ({ categoryId, ...body }) =>
  (categoryId ? http.put(`/api/staff/categories/${categoryId}`, body) : http.post('/api/staff/categories', body));
export const listShipCostsAdmin = () => http.get('/api/staff/ship-costs');
export const updateShipCost = (id, priceShip) => http.put(`/api/staff/ship-costs/${id}`, { priceShip });
