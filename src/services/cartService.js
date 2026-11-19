// [TV2] Giỏ hàng: UC03, UC08
// Customer: giỏ lưu trên server.  Guest: giỏ lưu ở trình duyệt (xem store/cartSlice.js), server chỉ tính giá.
import http from '../api/http.js';

// item = { variantId, colorId, quantity }
export const getCart = () => http.get('/api/customer/cart');
export const addItem = (item) => http.post('/api/customer/cart/items', item);
export const updateItem = (item) => http.put('/api/customer/cart/items', item);
export const removeItems = (keys) => http.delete('/api/customer/cart/items', { data: { keys } }); // keys: ['variantId|colorId']
export const mergeGuestCart = (items) => http.post('/api/customer/cart/merge', { items });

/** Tính giá/tồn kho cho giỏ Guest. check = dòng cần kiểm tra số lượng (khi thêm/sửa) */
export const previewCart = (items, check) => http.post('/api/public/cart/preview', { items, check });
