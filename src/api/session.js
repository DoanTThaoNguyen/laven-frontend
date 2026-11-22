// Lưu phiên đăng nhập (AuthResponse) ở localStorage để F5 không mất.
// Backend LAVEN trả: { accessToken, refreshToken, tokenType, expiresIn, user }
const mock = import.meta.env.VITE_USE_MOCK === 'true';
const KEY = mock ? 'laven_mock_session' : 'laven_session';

export function getSession() {
  try {
    const session = JSON.parse(localStorage.getItem(KEY));
    if (!mock && session?.accessToken?.startsWith('mock.')) return null;
    return session;
  } catch { return null; }
}
export function setSession(auth) {
  localStorage.setItem(KEY, JSON.stringify(auth));
}
export function clearSession() {
  localStorage.removeItem(KEY);
}
