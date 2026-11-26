// Chat mock chạy trên trình duyệt. Chế độ backend dùng Firebase Realtime Database.
import { USE_MOCK } from '../api/http.js';

export async function connectChat(user) {
  if (!USE_MOCK) {
    const { connectFirebaseChat } = await import('./firebaseChatService.js');
    return connectFirebaseChat(user.userId);
  }
  const reader = ['STAFF', 'ADMIN'].includes(user.role) ? 'support-team' : user.userId;
  const cursorKey = (customerId) => `laven-chat-cursor:${reader}:${customerId}`;
  const readCursor = (customerId) => localStorage.getItem(cursorKey(customerId)) ?? '';
  async function advanceReadCursor(customerId, messageId) {
    if (messageId <= readCursor(customerId)) return;
    localStorage.setItem(cursorKey(customerId), messageId);
    listeners.forEach((fn) => fn());
  }
  return {
    subscribeMessages,
    async loadOlderMessages(customerId, before, limit) {
      return toList(read()[customerId]).filter((message) => message.id < before).slice(-limit);
    },
    subscribeConversations: (callback, _onError, options) => subscribeConversations(callback, readCursor, options),
    markReadByStaff(customerId, messages = toList(read()[customerId])) {
      const latest = messages.reduce((id, message) => message.nguoiGuiId === customerId && message.id > id ? message.id : id, '');
      return advanceReadCursor(customerId, latest);
    },
    subscribeReadCursor(customerId, callback) {
      const key = cursorKey(customerId);
      const refresh = () => callback(localStorage.getItem(key) ?? '');
      const onStorage = (event) => { if (event.key === key) refresh(); };
      refresh();
      listeners.add(refresh);
      window.addEventListener('storage', onStorage);
      return () => { listeners.delete(refresh); window.removeEventListener('storage', onStorage); };
    },
    advanceReadCursor,
    sendMessage: (customerId, text) => sendMessage(customerId, user.userId, text,
      user.role === 'CUSTOMER' ? { fullName: user.fullName, email: user.email } : undefined),
    close() {},
  };
}

const KEY = 'laven_chats';
const listeners = new Set();

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
function write(data) {
  localStorage.setItem(KEY, JSON.stringify(data));
  listeners.forEach((fn) => fn());
}
if (USE_MOCK) window.addEventListener('storage', (e) => {
  if (e.key === KEY || e.key?.startsWith('laven-chat-cursor:')) listeners.forEach((fn) => fn());
});

const pad = (n) => String(n).padStart(2, '0');
export function guiLucNow() {
  const d = new Date();
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
let latestMockTime = 0;
const pushId = () => {
  latestMockTime = Math.max(Date.now(), latestMockTime + 1);
  return '-' + latestMockTime.toString(36) + Math.random().toString(36).slice(2, 8);
};

function toList(conv) {
  return Object.entries(conv?.messages || {}).map(([id, m]) => ({ id, ...m }));
}

/** Nghe tin nhắn của 1 khách. Trả hàm hủy nghe. */
export function subscribeMessages(customerId, cb, _onError, { limit } = {}) {
  const run = () => {
    const messages = toList(read()[customerId]);
    cb(limit ? messages.slice(-limit) : messages);
  };
  run();
  listeners.add(run);
  return () => listeners.delete(run);
}

/** customer: { fullName, email } – truyền khi khách gửi để nhân viên thấy tên */
export function sendMessage(customerId, nguoiGuiId, noiDung, customer) {
  const text = noiDung.trim();
  if (!text) return;
  const data = read();
  data[customerId] ||= { messages: {} };
  if (customer) data[customerId].customer = customer;
  data[customerId].messages[pushId()] = { guiLuc: guiLucNow(), nguoiGuiId, noiDung: text };
  write(data);
}

/** Danh sách hội thoại cho nhân viên (mới nhất trước) */
function subscribeConversations(cb, readCursor, { before } = {}) {
  const run = () => {
    const data = read();
    const keys = Object.keys(data).sort().filter((id) => !before || id < before).slice(-10);
    const list = keys.map((customerId) => {
      const conv = data[customerId];
      const msgs = toList(conv);
      const last = msgs[msgs.length - 1];
      const cursor = readCursor(customerId);
      const unread = Number(last?.nguoiGuiId === customerId && last.id > cursor);
      return { customerId, customer: conv.customer || null, last, unread };
    }).filter((c) => c.last);
    cb(list, keys.length === 10 ? keys[0] : null);
  };
  run();
  listeners.add(run);
  return () => listeners.delete(run);
}

export function parseGuiLuc(s) {
  const [d, t] = s.split(' ');
  const [dd, mm, yyyy] = d.split('/');
  return new Date(`${yyyy}-${mm}-${dd}T${t}`).getTime();
}
