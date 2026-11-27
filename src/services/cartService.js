// [TV2] Giỏ hàng: UC03, UC08
// Customer: giỏ lưu trên server.  Guest: giỏ lưu ở trình duyệt (xem store/cartSlice.js), server chỉ tính giá.
import http, { USE_MOCK } from '../api/http.js';

const cartItemsPath = '/api/customer/cart/items';

function cartLines(response) {
  if (Array.isArray(response)) return response;
  if (!Array.isArray(response?.items)) throw new Error('Máy chủ trả dữ liệu giỏ hàng không hợp lệ');
  return response.items.map((item) => ({
    ...item,
    key: `${item.variantId}|${item.colorId}`,
    product: item.productId ? {
      productId: item.productId,
      displayName: item.productName,
      categoryName: item.categoryName,
      imageUrl: item.imageUrl,
    } : null,
    variant: { size: item.size },
    color: { name: item.colorName },
    maxQty: item.maxQuantityPerOrder,
    unavailable: !item.available,
  }));
}

export const getCart = async () => cartLines(await http.get(cartItemsPath));
export const addItem = async (item) => cartLines(await http.post(cartItemsPath, item));
export const updateItem = async (item) => cartLines(await http.put(cartItemsPath, item));
export const mergeGuestCart = async (items) => cartLines(await http.post('/api/customer/cart/merge', { items }));

export async function removeItems(keys) {
  if (USE_MOCK) return cartLines(await http.delete(cartItemsPath, { data: { keys } }));
  let result;
  for (const key of keys) {
    const [variantId, colorId] = key.split('|');
    result = await http.delete(cartItemsPath, { params: { variantId, colorId } });
  }
  return result ? cartLines(result) : getCart();
}

export async function previewCart(items, check) {
  const lines = cartLines(await http.post('/api/public/cart/preview', USE_MOCK ? { items, check } : { items }));
  if (check && !USE_MOCK) {
    const line = lines.find((item) => item.variantId === check.variantId && item.colorId.toUpperCase() === check.colorId.toUpperCase());
    if (!line || line.unavailable || line.quantity !== check.quantity) {
      throw new Error(line?.warning || 'Số lượng hoặc lựa chọn sản phẩm không hợp lệ');
    }
  }
  return lines;
}
