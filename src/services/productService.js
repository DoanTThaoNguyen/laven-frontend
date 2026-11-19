// [TV1] Sản phẩm công khai (không cần đăng nhập): UC01, UC02
import http from '../api/http.js';

/** params: { keyword, category, brand, minPrice, maxPrice, color, size, material, onSale, sort } */
export const getProducts = (params = {}) => http.get('/api/public/products', { params });
export const getProduct = (id) => http.get(`/api/public/products/${id}`);
export const getCategories = () => http.get('/api/public/categories');
export const getShipCosts = () => http.get('/api/public/ship-costs');
export const getFilterOptions = () => http.get('/api/public/filter-options');
