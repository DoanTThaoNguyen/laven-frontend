// Lưu phiên đăng nhập (AuthResponse) ở localStorage để F5 không mất.
// Backend LAVEN trả: { accessToken, refreshToken, tokenType, expiresIn, user }
const KEY = 'laven_session';

export function getSession() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
export function setSession(auth) {
  localStorage.setItem(KEY, JSON.stringify(auth));
}
export function clearSession() {
  localStorage.removeItem(KEY);
}
