// Giỏ hàng (quy trình 6) – [TV2]
// - Customer: mọi thao tác gọi API /api/customer/cart/... (giỏ lưu DB)
// - Guest: món lưu ở localStorage [{variantId, colorId, quantity}], gọi /api/public/cart/preview để lấy giá + tồn kho
// Backend trả CartResponse { items, estimatedTotal } → toCartLines() đổi sang dạng dòng mà các trang đang dùng.
import { createSlice, createAsyncThunk, isAnyOf } from '@reduxjs/toolkit';
import * as cartApi from '../services/cartService.js';
import { toCartLines, checkGuestLine, normalizeColorId } from '../utils/cartLines.js';

const GUEST_KEY = 'laven_guest_cart';
const readGuest = () => { try { return JSON.parse(localStorage.getItem(GUEST_KEY)) || []; } catch { return []; } };
const writeGuest = (items) => localStorage.setItem(GUEST_KEY, JSON.stringify(items));
const same = (a, b) => a.variantId === b.variantId && a.colorId === b.colorId;
const isCustomer = (getState) => getState().auth.user?.role === 'CUSTOMER';
const clean = (item) => ({ variantId: item.variantId, colorId: normalizeColorId(item.colorId), quantity: Number(item.quantity) });
const previewGuest = async (items) => toCartLines(await cartApi.previewCart(items));

export const fetchCart = createAsyncThunk('cart/fetch', async (_, { getState }) => {
  if (isCustomer(getState)) return toCartLines(await cartApi.getCart());
  const guest = readGuest();
  const lines = await previewGuest(guest);
  // Server đã cắt số lượng về mức cho phép → ghi lại để localStorage khớp với màn hình
  writeGuest(guest.map((i) => {
    const l = lines.find((x) => same(x, i));
    return l && !l.unavailable && l.quantity > 0 && l.quantity < i.quantity ? { ...i, quantity: l.quantity } : i;
  }));
  return lines;
});

/** item = { variantId, colorId, quantity } – trùng món thì cộng dồn */
export const addToCart = createAsyncThunk('cart/add', async (raw, { getState }) => {
  const item = clean(raw);
  if (isCustomer(getState)) return toCartLines(await cartApi.addItem(item));
  const items = readGuest();
  const quantity = (items.find((i) => same(i, item))?.quantity || 0) + item.quantity;
  const next = items.some((i) => same(i, item))
    ? items.map((i) => (same(i, item) ? { ...i, quantity } : i))
    : [...items, item];
  const lines = await previewGuest(next);
  checkGuestLine(lines, item.variantId, item.colorId, quantity); // lỗi thì không lưu
  writeGuest(next);
  return lines;
});

export const updateCartItem = createAsyncThunk('cart/update', async (raw, { getState }) => {
  const item = clean(raw);
  if (isCustomer(getState)) return toCartLines(await cartApi.updateItem(item));
  const next = readGuest().map((i) => (same(i, item) ? { ...i, quantity: item.quantity } : i));
  const lines = await previewGuest(next);
  checkGuestLine(lines, item.variantId, item.colorId, item.quantity);
  writeGuest(next);
  return lines;
});

/** keys: ['variantId|colorId', ...] – backend xóa từng món nên gọi lần lượt */
export const removeCartItems = createAsyncThunk('cart/remove', async (keys, { getState }) => {
  if (isCustomer(getState)) {
    let res = null;
    for (const key of keys) {
      const [variantId, colorId] = key.split('|');
      res = await cartApi.removeItem(variantId, colorId);
    }
    return toCartLines(res ?? await cartApi.getCart());
  }
  const next = readGuest().filter((i) => !keys.includes(`${i.variantId}|${i.colorId}`));
  writeGuest(next);
  return previewGuest(next);
});

/** Gọi ngay sau khi Customer đăng nhập: gộp giỏ Guest vào giỏ tài khoản, thành công thì xóa localStorage */
export const mergeGuestCart = createAsyncThunk('cart/merge', async () => {
  const guest = readGuest();
  if (!guest.length) return toCartLines(await cartApi.getCart());
  const res = await cartApi.mergeGuestCart(guest);
  localStorage.removeItem(GUEST_KEY);
  return toCartLines(res);
});

const cartSlice = createSlice({
  name: 'cart',
  initialState: { lines: [], loading: false },
  reducers: {},
  extraReducers: (b) => {
    b.addCase(fetchCart.pending, (s) => { s.loading = true; });
    b.addCase(fetchCart.rejected, (s) => { s.loading = false; });
    b.addMatcher(
      isAnyOf(fetchCart.fulfilled, addToCart.fulfilled, updateCartItem.fulfilled, removeCartItems.fulfilled, mergeGuestCart.fulfilled),
      (s, { payload }) => { s.lines = payload || []; s.loading = false; },
    );
    // Đăng xuất → xóa giỏ đang hiển thị (App sẽ nạp lại giỏ Guest)
    b.addMatcher((a) => a.type === 'auth/logout/fulfilled' || a.type === 'auth/loggedOut', (s) => { s.lines = []; });
  },
});

export const selectCartCount = (state) => state.cart.lines.reduce((s, l) => s + l.quantity, 0);

export default cartSlice.reducer;
