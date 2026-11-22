// Chat mock chạy trên trình duyệt. Chế độ backend dùng Firebase Realtime Database.
import { USE_MOCK } from '../api/http.js';

export async function connectChat(user) {
  if (!USE_MOCK) {
    const { connectFirebaseChat } = await import('./firebaseChatService.js');
    return connectFirebaseChat(user.userId);
  }
  return {
    subscribeMessages, subscribeConversations, markReadByStaff,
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
if (USE_MOCK) window.addEventListener('storage', (e) => { if (e.key === KEY) listeners.forEach((fn) => fn()); });

const pad = (n) => String(n).padStart(2, '0');
export function guiLucNow() {
  const d = new Date();
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
const pushId = () => '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function toList(conv) {
  return Object.entries(conv?.messages || {}).map(([id, m]) => ({ id, ...m }));
}

/** Nghe tin nhắn của 1 khách. Trả hàm hủy nghe. */
export function subscribeMessages(customerId, cb) {
  const run = () => cb(toList(read()[customerId]));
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
  data[customerId].lastReadByStaff = nguoiGuiId !== customerId ? Date.now() : data[customerId].lastReadByStaff || 0;
  write(data);
}

export function markReadByStaff(customerId) {
  const data = read();
  if (!data[customerId]) return;
  data[customerId].lastReadByStaff = Date.now();
  localStorage.setItem(KEY, JSON.stringify(data));
}

/** Danh sách hội thoại cho nhân viên (mới nhất trước) */
export function subscribeConversations(cb) {
  const run = () => {
    const data = read();
    const list = Object.entries(data).map(([customerId, conv]) => {
      const msgs = toList(conv);
      const last = msgs[msgs.length - 1];
      const unread = msgs.filter((m) => m.nguoiGuiId === customerId && parseGuiLuc(m.guiLuc) > (conv.lastReadByStaff || 0)).length;
      return { customerId, customer: conv.customer || null, last, unread };
    }).filter((c) => c.last);
    list.sort((a, b) => parseGuiLuc(b.last.guiLuc) - parseGuiLuc(a.last.guiLuc));
    cb(list);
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
