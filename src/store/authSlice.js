// Người dùng đăng nhập. Phiên (token + user) được lưu ở localStorage qua api/session.js
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as authApi from '../services/authService.js';
import { getSession, setSession, clearSession } from '../api/session.js';
import { mergeGuestCart } from './cartSlice.js';

export const login = createAsyncThunk('auth/login', async ({ email, password }, { dispatch }) => {
  const auth = await authApi.login({ email, password });
  setSession(auth);
  if (auth.user.role === 'CUSTOMER') await dispatch(mergeGuestCart());
  return auth.user;
});

export const logout = createAsyncThunk('auth/logout', async () => {
  try { await authApi.logout(getSession()?.refreshToken); } catch { /* vẫn đăng xuất phía giao diện */ }
  clearSession();
});

/** Lấy lại thông tin mới nhất của mình (GET /api/users/me) */
export const fetchMe = createAsyncThunk('auth/fetchMe', async () => {
  const me = await authApi.getMe();
  const s = getSession();
  if (s) setSession({ ...s, user: me });
  return me;
});

const authSlice = createSlice({
  name: 'auth',
  initialState: { user: getSession()?.user ?? null },
  reducers: {
    userUpdated: (state, { payload }) => { state.user = payload; },
    loggedOut: (state) => { state.user = null; },
  },
  extraReducers: (b) => {
    b.addCase(login.fulfilled, (s, { payload }) => { s.user = payload; });
    b.addCase(logout.fulfilled, (s) => { s.user = null; });
    b.addCase(fetchMe.fulfilled, (s, { payload }) => { s.user = payload; });
  },
});

export const { userUpdated, loggedOut } = authSlice.actions;

/** Cập nhật user sau khi sửa hồ sơ; truyền null = xóa phiên (vd. sau khi đổi mật khẩu) */
export const setUser = (user) => (dispatch) => {
  if (!user) { clearSession(); dispatch(loggedOut()); return; }
  const s = getSession();
  if (s) setSession({ ...s, user });
  dispatch(userUpdated(user));
};

export default authSlice.reducer;
