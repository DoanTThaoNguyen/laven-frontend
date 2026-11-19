// Adapter giả lập cho axios: thay vì gửi request lên mạng, tìm endpoint trong routes.js và chạy hàm mock.
// Request/response đi qua đúng các interceptor của http.js, nên khi tắt mock mọi thứ chạy y hệt với backend thật.
import { AxiosError } from 'axios';
import { routes } from './routes.js';
import { byId } from './store.js';
import { setCurrentUser } from './session.js';
import { toUserResponse } from './handlers/auth.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** '/api/staff/orders/:id' + '/api/staff/orders/ORD1' → { id: 'ORD1' } hoặc null */
function matchPath(pattern, path) {
  const p = pattern.split('/').filter(Boolean);
  const a = path.split('/').filter(Boolean);
  if (p.length !== a.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(a[i]);
    else if (p[i] !== a[i]) return null;
  }
  return params;
}

function parseBody(data) {
  if (!data) return {};
  if (data instanceof FormData) {
    const o = {};
    for (const [k, v] of data.entries()) o[k] = k in o ? [].concat(o[k], v) : v;
    return o;
  }
  if (typeof data === 'string') { try { return JSON.parse(data); } catch { return {}; } }
  return data;
}

/** Đọc "Bearer mock.<userId>" → người dùng đang gọi (giống JwtAuthenticationFilter) */
function userFromToken(header) {
  const token = (header || '').replace(/^Bearer\s+/i, '');
  if (!token) return { user: null };
  const u = token.startsWith('mock.') ? byId.user(token.slice(5)) : null;
  if (!u || !u.status) return { invalid: true };
  return { user: toUserResponse(u) };
}

function errorResponse(config, status, message) {
  const response = { data: { status, message, timestamp: new Date().toISOString() }, status, statusText: '', headers: {}, config };
  return new AxiosError(message, String(status), config, null, response);
}

export async function mockAdapter(config) {
  await wait(200); // giả lập độ trễ mạng để thấy trạng thái "đang tải"

  const method = config.method.toUpperCase();
  const [path, qs = ''] = config.url.replace(/^https?:\/\/[^/]+/, '').split('?');
  const query = { ...Object.fromEntries(new URLSearchParams(qs)), ...(config.params || {}) };
  const authHeader = config.headers?.get ? config.headers.get('Authorization') : config.headers?.Authorization;

  let route, params;
  for (const r of routes) {
    if (r[0] !== method) continue;
    params = matchPath(r[1], path);
    if (params) { route = r; break; }
  }
  if (!route) throw errorResponse(config, 404, `[Mock] Chưa có endpoint ${method} ${path}`);

  const who = userFromToken(authHeader);
  if (who.invalid) throw errorResponse(config, 401, 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
  setCurrentUser(who.user);

  try {
    const result = await route[2]({ params, query, body: parseBody(config.data) });
    // JSON hóa giống dữ liệu đi qua mạng (cũng tránh Redux "đóng băng" object của db giả)
    const data = result === undefined ? null : JSON.parse(JSON.stringify(result));
    return { data, status: 200, statusText: 'OK', headers: {}, config, request: {} };
  } catch (e) {
    if (!e.status) console.error('[Mock] Lỗi trong handler', method, path, e);
    throw errorResponse(config, e.status || 500, e.message || 'Lỗi máy chủ');
  }
}
