// Redux store – state dùng chung toàn app: auth (người dùng), cart (giỏ hàng), toast (thông báo)
import { configureStore } from '@reduxjs/toolkit';
import authReducer, { loggedOut } from './authSlice.js';
import cartReducer from './cartSlice.js';
import toastReducer from './toastSlice.js';
import { setUnauthorizedHandler } from '../api/http.js';
import { clearSession } from '../api/session.js';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    cart: cartReducer,
    toast: toastReducer,
  },
});

// Backend trả 401 (token hết hạn / không hợp lệ) → xóa phiên, coi như đăng xuất
setUnauthorizedHandler(() => {
  clearSession();
  store.dispatch(loggedOut());
});
