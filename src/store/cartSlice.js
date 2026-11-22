// Giỏ hàng (quy trình 6)
// - Customer: mọi thao tác gọi API /api/customer/cart/...
// - Guest: món lưu ở localStorage [{variantId, colorId, quantity}], gọi /api/public/cart/preview để lấy giá + tồn kho
import { createSlice, createAsyncThunk, isAnyOf } from '@reduxjs/toolkit';
import * as cartApi from '../services/cartService.js';

const GUEST_KEY = 'laven_guest_cart';
const readGuest = () => { try { return JSON.parse(localStorage.getItem(GUEST_KEY)) || []; } catch { return []; } };
const writeGuest = (items) => localStorage.setItem(GUEST_KEY, JSON.stringify(items));
const same = (a, b) => a.variantId === b.variantId && a.colorId === b.colorId;
const isCustomer = (getState) => getState().auth.user?.role === 'CUSTOMER';

export const fetchCart = createAsyncThunk('cart/fetch', (_, { getState }) =>
  (isCustomer(getState) ? cartApi.getCart() : cartApi.previewCart(readGuest())));

/** item = { variantId, colorId, quantity } – trùng món thì cộng dồn */
export const addToCart = createAsyncThunk('cart/add', async (item, { getState }) => {
  if (isCustomer(getState)) return cartApi.addItem(item);
  const items = readGuest();
  const quantity = (items.find((i) => same(i, item))?.quantity || 0) + item.quantity;
  const next = items.some((i) => same(i, item))
    ? items.map((i) => (same(i, item) ? { ...i, quantity } : i))
    : [...items, item];
  const lines = await cartApi.previewCart(next, { ...item, quantity }); // server báo lỗi nếu vượt tồn kho
  writeGuest(next);
  return lines;
});

export const updateCartItem = createAsyncThunk('cart/update', async (item, { getState }) => {
  if (isCustomer(getState)) return cartApi.updateItem(item);
  const next = readGuest().map((i) => (same(i, item) ? { ...i, quantity: item.quantity } : i));
  const lines = await cartApi.previewCart(next, item);
  writeGuest(next);
  return lines;
});

/** keys: ['variantId|colorId', ...] */
export const removeCartItems = createAsyncThunk('cart/remove', async (keys, { getState, dispatch }) => {
  if (isCustomer(getState)) {
    try {
      return await cartApi.removeItems(keys);
    } catch (error) {
      await dispatch(fetchCart());
      throw error;
    }
  }
  const next = readGuest().filter((i) => !keys.includes(`${i.variantId}|${i.colorId}`));
  writeGuest(next);
  return cartApi.previewCart(next);
});

/** Gọi ngay sau khi Customer đăng nhập: gộp giỏ Guest vào giỏ tài khoản */
export const mergeGuestCart = createAsyncThunk('cart/merge', async () => {
  const guest = readGuest();
  if (!guest.length) return cartApi.getCart();
  const lines = await cartApi.mergeGuestCart(guest);
  localStorage.removeItem(GUEST_KEY);
  return lines;
});

const cartSlice = createSlice({
  name: 'cart',
  initialState: { lines: [], loading: false, error: null },
  reducers: {},
  extraReducers: (b) => {
    b.addCase(fetchCart.pending, (s) => { s.loading = true; s.error = null; });
    b.addCase(fetchCart.rejected, (s, { error }) => { s.loading = false; s.error = error.message; });
    b.addMatcher(
      isAnyOf(fetchCart.fulfilled, addToCart.fulfilled, updateCartItem.fulfilled, removeCartItems.fulfilled, mergeGuestCart.fulfilled),
      (s, { payload }) => { s.lines = payload; s.loading = false; s.error = null; },
    );
    // Đăng xuất → xóa giỏ đang hiển thị (App sẽ nạp lại giỏ Guest)
    b.addMatcher((a) => a.type === 'auth/logout/fulfilled' || a.type === 'auth/loggedOut', (s) => { s.lines = []; s.error = null; });
  },
});

export const selectCartCount = (state) => state.cart.lines.reduce((s, l) => s + l.quantity, 0);

export default cartSlice.reducer;
