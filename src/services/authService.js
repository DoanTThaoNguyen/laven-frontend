// [TV2] Xác thực + hồ sơ (AuthController, UserController)
import http from '../api/http.js';

export const login = (body) => http.post('/api/auth/login', body);                  // { email, password }
export const logout = (refreshToken) => http.post('/api/auth/logout', { refreshToken });
export const register = (body) => http.post('/api/auth/register', body);
export const verifyEmail = (token) => http.get('/api/auth/verify', { params: { token } });
export const forgotPassword = (email) => http.post('/api/auth/forgot-password', { email });
export const resetPassword = (body) => http.post('/api/auth/reset-password', body);  // { token, newPassword }
export const changePassword = (body) => http.post('/api/auth/change-password', body); // { currentPassword, newPassword }
/** Lấy access token mới; api/http.js tự gọi khi gặp 401 nên trang không cần gọi trực tiếp */
export const refresh = (refreshToken) => http.post('/api/auth/refresh', { refreshToken });

export const getMe = () => http.get('/api/users/me');
export const updateMe = (body) => http.put('/api/users/me', body);
/** Đổi email (mọi role): backend gửi link xác thực tới email mới; email chỉ đổi khi bấm link */
export const requestEmailChange = (body) => http.post('/api/users/me/email', body); // { newEmail, currentPassword }

/** Chỉ có khi chạy dữ liệu mẫu (VITE_USE_MOCK=true) */
export const getDemoAccounts = () => http.get('/api/dev/demo-accounts');
