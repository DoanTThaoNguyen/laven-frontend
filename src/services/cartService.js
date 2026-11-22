// [TV2] Giỏ hàng: UC03, UC08 – khớp CartController (LAVEN backend)
// Customer: giỏ lưu trên server.  Guest: giỏ lưu ở trình duyệt (xem store/cartSlice.js), server chỉ tính giá.
// Mọi API giỏ trả về CartResponse { items: CartItemResponse[], estimatedTotal }
import http from '../api/http.js';

// item = { variantId, colorId, quantity }   (CartItemRequest)
export const getCart = () => http.get('/api/customer/cart/items');
export const addItem = (item) => http.post('/api/customer/cart/items', item);
export const updateItem = (item) => http.put('/api/customer/cart/items', item);
/** Backend xóa từng món: DELETE /api/customer/cart/items?variantId=..&colorId=.. */
export const removeItem = (variantId, colorId) =>
  http.delete('/api/customer/cart/items', { params: { variantId, colorId } });
export const mergeGuestCart = (items) => http.post('/api/customer/cart/merge', { items });

/** Guest: gửi giỏ localStorage lên để lấy giá hiện tại, tồn kho, cảnh báo (không ghi DB) */
export const previewCart = (items) => http.post('/api/public/cart/preview', { items });
