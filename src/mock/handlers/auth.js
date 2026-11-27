// Nhóm API Xác thực + Hồ sơ (AuthController, UserController – phần TV2)
// Endpoint thật ghi ở comment từng hàm. Hiện đang chạy bằng dữ liệu giả lập.
import { db, save, fail, genId, byId, toUserResponse } from '../store.js';
import { currentUser } from '../session.js';
import { checkoutDemoUserId } from '../checkoutDemo.js';

export { toUserResponse };

const GMAIL = /^[A-Za-z0-9._%+-]+@gmail\.com$/;

/** POST /api/auth/login  body: { email, password } */
export async function login({ email, password }) {
  if (!email || !password) fail(400, 'Vui lòng nhập email và mật khẩu');
  const u = db.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
  if (!u) fail(401, 'Email hoặc mật khẩu không đúng');
  if (!u.status) fail(403, `Tài khoản đã bị khóa${u.lockedReason ? ': ' + u.lockedReason : ''}`);
  const auth = {
    accessToken: `mock.${u.userId}`,          // adapter.js đọc userId từ token này
    refreshToken: `mock-refresh.${u.userId}`,
    tokenType: 'Bearer',
    expiresIn: 900,
    user: toUserResponse(u),
  };
  return auth;
}

/** POST /api/auth/refresh  body: { refreshToken } → AuthResponse mới */
export async function refresh({ refreshToken } = {}) {
  const userId = (refreshToken || '').startsWith('mock-refresh.') ? refreshToken.slice('mock-refresh.'.length) : null;
  const u = userId && byId.user(userId);
  if (!u) fail(401, 'Refresh token không hợp lệ hoặc đã hết hạn');
  if (!u.status) fail(403, 'Tài khoản đã bị khóa');
  return { accessToken: `mock.${u.userId}`, refreshToken: `mock-refresh.${u.userId}`, tokenType: 'Bearer', expiresIn: 900, user: toUserResponse(u) };
}

/** POST /api/auth/logout  body: { refreshToken } */
export async function logout() {
  return { message: 'Đăng xuất thành công' };
}

/** POST /api/auth/register  → gửi email xác thực (link hạn 30 phút) */
export async function register(data) {
  if (!GMAIL.test(data.email || '')) fail(400, 'Email phải có đuôi @gmail.com');
  if (db.users.some((u) => u.email.toLowerCase() === data.email.toLowerCase())) fail(409, 'Email đã được sử dụng');
  if ((data.password || '').length < 8) fail(400, 'Mật khẩu tối thiểu 8 ký tự');
  // Mock: tạo luôn tài khoản để bạn thử đăng nhập. Backend thật tạo PendingRegistration.
  db.users.push({
    userId: genId('USR'), email: data.email, phone: data.phone, fullName: data.fullName,
    addressLine: null, ward: null, city: null, role: 'CUSTOMER', status: true,
    dateOfBirth: data.dateOfBirth || null, gender: data.gender || null, hireDate: null,
    lockedDate: null, lockedReason: null, pendingLock: false,
  });
  save();
  return { message: 'Đăng ký thành công. Vui lòng kiểm tra email để xác thực tài khoản' };
}

/** GET /api/auth/verify?token= */
export async function verifyEmail(token) {
  if (!token) fail(400, 'Link xác thực không hợp lệ hoặc đã hết hạn');
  return { message: 'Xác thực email thành công. Bạn có thể đăng nhập' };
}

/** POST /api/auth/forgot-password  body: { email } */
export async function forgotPassword(email) {
  if (!email) fail(400, 'Vui lòng nhập email');
  return { message: 'Nếu email tồn tại trong hệ thống, chúng tôi đã gửi link đặt lại mật khẩu' };
}

/** POST /api/auth/reset-password  body: { token, newPassword } */
export async function resetPassword({ token, newPassword }) {
  if (!token) fail(400, 'Link đặt lại mật khẩu không hợp lệ hoặc đã hết hạn');
  if ((newPassword || '').length < 8) fail(400, 'Mật khẩu tối thiểu 8 ký tự');
  return { message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại' };
}

/** POST /api/auth/change-password  body: { currentPassword, newPassword }  (ChangePasswordRequest) */
export async function changePassword({ currentPassword, newPassword }) {
  if (!currentPassword) fail(400, 'Vui lòng nhập mật khẩu hiện tại');
  if ((newPassword || '').length < 8) fail(400, 'Mật khẩu mới tối thiểu 8 ký tự');
  if (newPassword === currentPassword) fail(400, 'Mật khẩu mới phải khác mật khẩu hiện tại');
  return { message: 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại' };
}

/** GET /api/users/me */
export async function getMe() {
  const me = currentUser();
  if (!me) fail(401, 'Chưa đăng nhập hoặc phiên đăng nhập đã hết hạn');
  return toUserResponse(byId.user(me.userId));
}

/** PUT /api/users/me  body: UpdateProfileRequest */
export async function updateMe(data) {
  const me = currentUser();
  const u = byId.user(me.userId);
  if (!data.fullName?.trim()) fail(400, 'Họ tên không được rỗng');
  if (data.phone && !/^0\d{9}$/.test(data.phone)) fail(400, 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0');
  Object.assign(u, {
    fullName: data.fullName.trim(), phone: data.phone, addressLine: data.addressLine,
    ward: data.ward, city: data.city, dateOfBirth: data.dateOfBirth || null, gender: data.gender || null,
  });
  save();
  return toUserResponse(u);
}

/** POST /api/users/me/email  body: { newEmail, currentPassword }  (ChangeEmailRequest)
 *  Mock không gửi mail và không đổi email, chỉ kiểm tra giống backend rồi trả thông báo. */
export async function requestEmailChange({ newEmail, currentPassword }) {
  const me = currentUser();
  if (!me) fail(401, 'Chưa đăng nhập hoặc phiên đăng nhập đã hết hạn');
  const email = String(newEmail || '').trim().toLowerCase();
  if (!GMAIL.test(email)) fail(400, 'Email không hợp lệ');
  if (email === byId.user(me.userId).email.toLowerCase()) fail(400, 'Email mới phải khác email hiện tại');
  if (!currentPassword) fail(400, 'Mật khẩu hiện tại không đúng');
  if (db.users.some((u) => u.email.toLowerCase() === email)) fail(409, 'Email đã được sử dụng');
  return { message: 'Đã gửi link xác thực tới email mới. Vui lòng kiểm tra hộp thư (link có hiệu lực 30 phút)' };
}

/** Tài khoản mẫu để đăng nhập nhanh khi demo giao diện */
export function demoAccounts() {
  const admin = db.users.find((u) => u.role === 'ADMIN' && u.status);
  const staff = db.users.find((u) => u.role === 'STAFF' && u.status);
  const counts = {};
  db.orders.forEach((o) => { counts[o.customerId] = (counts[o.customerId] || 0) + 1; });
  const customer = db.users
    .filter((u) => u.role === 'CUSTOMER' && u.status && !u.pendingLock && u.userId !== checkoutDemoUserId)
    .sort((a, b) => (counts[b.userId] || 0) - (counts[a.userId] || 0))[0];
  const checkoutDemo = byId.user(checkoutDemoUserId);
  return [customer, checkoutDemo?.status && checkoutDemo, staff, admin].filter(Boolean).map(toUserResponse);
}
