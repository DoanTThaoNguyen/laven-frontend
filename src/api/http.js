// ============================================================
// HTTP CLIENT DUY NHẤT CỦA APP (axios)
// ------------------------------------------------------------
// Mọi service gọi:  http.get / http.post / http.put / http.delete
// - Tự gắn "Authorization: Bearer <accessToken>"
// - Trả thẳng response.data (không cần .data ở service)
// - Lỗi luôn là Error có .message (lấy từ ErrorResponse { status, message } của backend) và .status
// - [TV2] Access token hết hạn (401) → tự gọi POST /api/auth/refresh một lần rồi gửi lại request;
//   refresh cũng lỗi thì mới đăng xuất
//
// NỐI BACKEND THẬT: sửa .env
//   VITE_API_URL=http://localhost:8080   ← địa chỉ backend
//   VITE_USE_MOCK=false                  ← tắt dữ liệu giả
// ============================================================
import axios from 'axios';
import { getSession, setSession } from './session.js';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

const http = axios.create({
  baseURL: API_URL,
  timeout: 20000,
});

// ---- Gắn JWT vào mọi request ----
http.interceptors.request.use((config) => {
  const token = getSession()?.accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ---- Chuẩn hóa kết quả + lỗi ----
let onUnauthorized = () => {};
/** store/index.js đăng ký: hết phiên (401) → tự đăng xuất */
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

// ---- [TV2] Refresh Token: nhiều request cùng gặp 401 thì chỉ gọi refresh MỘT lần ----
let refreshing = null;
function refreshAccessToken() {
  if (!refreshing) {
    const refreshToken = getSession()?.refreshToken;
    refreshing = (refreshToken
      ? http.post('/api/auth/refresh', { refreshToken }, { skipRefresh: true })
      : Promise.reject(new Error('Không có refresh token')))
      .then((auth) => { setSession(auth); return auth; }) // AuthResponse mới: accessToken, refreshToken, user
      .finally(() => { refreshing = null; });
  }
  return refreshing;
}
// Các API này không được tự refresh (tránh vòng lặp, hoặc 401 là do sai mật khẩu)
const NO_REFRESH = /\/api\/auth\/(login|refresh|logout)/;

http.interceptors.response.use(
  (res) => res.data,
  async (err) => {
    const status = err.response?.status;
    const cfg = err.config;
    if (status === 401 && getSession() && cfg && !cfg.skipRefresh && !cfg.retried && !NO_REFRESH.test(cfg.url || '')) {
      try {
        await refreshAccessToken();
        cfg.retried = true;
        return http(cfg); // interceptor request sẽ gắn accessToken mới
      } catch { /* refresh thất bại → xử lý như hết phiên bên dưới */ }
    }
    const message = err.response?.data?.message
      || (err.response ? `Lỗi ${status}` : 'Không kết nối được máy chủ, vui lòng thử lại');
    if (status === 401 && getSession() && !/\/api\/auth\/login/.test(cfg?.url || '')) onUnauthorized();
    const e = new Error(message);
    e.status = status;
    return Promise.reject(e);
  },
);

// ---- Dữ liệu giả: chặn request, trả kết quả từ src/mock (không gửi lên mạng) ----
if (USE_MOCK) {
  http.defaults.adapter = async (config) => {
    const { mockAdapter } = await import('../mock/adapter.js');
    return mockAdapter(config);
  };
}

export default http;
