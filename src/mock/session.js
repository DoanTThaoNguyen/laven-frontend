// Người dùng của request hiện tại (mock). adapter.js đọc header Authorization
// "Bearer mock.<userId>" rồi gán vào đây trước khi gọi handler – giống JwtFilter của backend.
let current = null;

export function setCurrentUser(user) {
  current = user;
}

export function currentUser() {
  return current;
}
