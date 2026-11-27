import { deleteApp, initializeApp } from 'firebase/app';
import { inMemoryPersistence, initializeAuth, signInWithCustomToken } from 'firebase/auth';
import { endBefore, get, getDatabase, limitToLast, onValue, orderByKey, push, query, ref, runTransaction, set } from 'firebase/database';
import http from '../api/http.js';
import { guiLucNow } from './chatService.js';

let connectionId = 0;

function messagesFrom(value) {
  return Object.entries(value ?? {}).flatMap(([id, item]) => {
    // The existing database may contain messages from the earlier demo schema.
    const { senderId, senderRole, content, sentAt, nguoiGuiId, noiDung, guiLuc } = item ?? {};
    const message = { id, nguoiGuiId: senderId ?? nguoiGuiId, senderRole, noiDung: content ?? noiDung, guiLuc: sentAt ?? guiLuc };
    return typeof message.nguoiGuiId === 'string' && typeof message.noiDung === 'string' && typeof message.guiLuc === 'string'
      ? [message] : [];
  }).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export async function connectFirebaseChat(userId) {
  const session = await http.get('/api/chat/session');
  if (session.userId !== userId || !session.firebaseToken || !session.firebaseConfig?.databaseURL) {
    throw new Error('Phiên chat Firebase không hợp lệ.');
  }
  const app = initializeApp(session.firebaseConfig, `laven-chat-${++connectionId}`);
  try {
    const auth = initializeAuth(app, { persistence: inMemoryPersistence });
    const { user } = await signInWithCustomToken(auth, session.firebaseToken);
    if (user.uid !== userId) throw new Error('Tài khoản Firebase không khớp với phiên LAVEN.');
    const { claims: { role: senderRole } } = await user.getIdTokenResult();
    if (!['CUSTOMER', 'STAFF', 'ADMIN'].includes(senderRole)) {
      throw new Error('Tài khoản Firebase chưa có vai trò chat hợp lệ.');
    }
    const database = getDatabase(app);
    const customers = new Map((session.customers ?? []).map((customer) => [customer.userId, customer]));
    const messagesRef = (customerId) => ref(database, `chats/${customerId}/messages`);
    let pendingKeys;
    function getConversationKeys() {
      pendingKeys ??= user.getIdToken().then(async (token) => {
        const url = new URL(session.firebaseConfig.databaseURL);
        url.pathname = '/chats.json';
        url.searchParams.set('shallow', 'true');
        url.searchParams.set('auth', token);
        const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error('Không tải được danh sách hội thoại.');
        return Object.keys((await response.json()) ?? {}).sort();
      }).finally(() => { pendingKeys = undefined; });
      return pendingKeys;
    }
    const cursorsPath = `chatReadCursors/${userId}`;
    const staffCursorsPath = 'chatStaffReadCursors';
    const cursorRef = (customerId) => ref(database, `${cursorsPath}/${customerId}`);
    const localKey = `laven-firebase-read:${session.firebaseConfig.databaseURL}:${userId}`;
    const localEvent = 'laven-firebase-read-updated';
    const denied = (error) => /permission.denied/i.test(error?.code || error?.message || '');
    const readLocal = () => {
      try { return JSON.parse(localStorage.getItem(localKey)) ?? {}; } catch { return {}; }
    };
    function subscribeLocal(callback) {
      const refresh = (event) => { if (event.key === localKey || event.detail === localKey) callback(readLocal()); };
      window.addEventListener('storage', refresh);
      window.addEventListener(localEvent, refresh);
      return () => { window.removeEventListener('storage', refresh); window.removeEventListener(localEvent, refresh); };
    }
    async function advanceCursor(customerId, messageId) {
      try {
        await runTransaction(cursorRef(customerId), (current) => !current || messageId > current ? messageId : undefined);
      } catch (error) {
        if (!denied(error)) throw error;
        const cursors = readLocal();
        if (messageId <= (cursors[customerId] ?? '')) return;
        cursors[customerId] = messageId;
        localStorage.setItem(localKey, JSON.stringify(cursors));
        window.dispatchEvent(new CustomEvent(localEvent, { detail: localKey }));
      }
    }

    return {
      subscribeMessages(customerId, callback, onError, { limit } = {}) {
        const source = messagesRef(customerId);
        return onValue(limit ? query(source, orderByKey(), limitToLast(limit)) : source,
          (snapshot) => callback(messagesFrom(snapshot.val())), onError);
      },
      async loadOlderMessages(customerId, before, limit) {
        const snapshot = await get(query(messagesRef(customerId), orderByKey(), endBefore(before), limitToLast(limit)));
        return messagesFrom(snapshot.val());
      },
      subscribeReadCursor(customerId, callback, onError) {
        let remoteCursor;
        const refresh = (local = readLocal()) => {
          if (remoteCursor === undefined) return;
          const cursor = local[customerId] ?? '';
          callback(cursor > remoteCursor ? cursor : remoteCursor);
        };
        const stopLocal = subscribeLocal(refresh);
        const stopRemote = onValue(cursorRef(customerId), (snapshot) => {
          remoteCursor = snapshot.val() ?? '';
          refresh();
        }, (error) => {
          if (!denied(error)) { onError?.(error); return; }
          remoteCursor = '';
          refresh();
        });
        return () => { stopRemote(); stopLocal(); };
      },
      subscribePeerReadCursor(customerId, callback) {
        const path = senderRole === 'CUSTOMER' ? `${staffCursorsPath}/${customerId}`
          : `chatReadCursors/${customerId}/${customerId}`;
        return onValue(ref(database, path), (snapshot) => callback(snapshot.val() ?? ''), () => callback(''));
      },
      advanceReadCursor: advanceCursor,
      subscribeConversations(callback, onError, { before, includeCustomers = true, messageLimit = 1 } = {}) {
        let ids;
        let cursors;
        let active = true;
        let refreshing = false;
        const requested = new Set();
        const recentByCustomer = new Map();
        const subscriptions = new Map();
        const emit = () => {
          if (!active || !ids || !cursors || ids.some((id) => !recentByCustomer.has(id))) return;
          const conversations = ids.flatMap((customerId) => {
            const recentMessages = recentByCustomer.get(customerId);
            const last = recentMessages.at(-1);
            if (!last) return [];
            const readThrough = cursors[customerId] ?? '';
            const unread = Number(last.nguoiGuiId === customerId && last.id > readThrough);
            return [{ customerId, customer: customers.get(customerId), last, unread, readThrough, recentMessages }];
          });
          callback(conversations, ids.length === 10 ? ids[0] : null);
        };
        const refresh = async () => {
          if (!active || refreshing) return;
          refreshing = true;
          try {
            const keys = await getConversationKeys();
            if (!active) return;
            ids = keys.filter((id) => !before || id < before).slice(-10);
            for (const [id, stop] of subscriptions) {
              if (ids.includes(id)) continue;
              stop();
              subscriptions.delete(id);
              recentByCustomer.delete(id);
            }
            for (const id of ids) {
              if (subscriptions.has(id)) continue;
              const recent = query(messagesRef(id), orderByKey(), limitToLast(messageLimit));
              subscriptions.set(id, onValue(recent, (snapshot) => {
                recentByCustomer.set(id, messagesFrom(snapshot.val()));
                emit();
              }, onError));
            }
            emit();
            const missing = includeCustomers ? ids.filter((id) => !customers.has(id) && !requested.has(id)) : [];
            if (!missing.length) return;
            missing.forEach((id) => requested.add(id));
            const rows = await http.get('/api/chat/customers', { params: { ids: missing.join(',') } });
            rows.forEach((customer) => customers.set(customer.userId, customer));
            emit();
          } catch (error) {
            if (active) onError?.(error);
          } finally {
            refreshing = false;
          }
        };
        void refresh();
        const timer = setInterval(refresh, 15000);
        const stopCursors = onValue(ref(database, staffCursorsPath), (snapshot) => {
          cursors = snapshot.val() ?? {};
          emit();
        }, onError);
        return () => {
          active = false;
          clearInterval(timer);
          subscriptions.forEach((stop) => stop());
          stopCursors();
        };
      },
      async sendMessage(customerId, content) {
        const text = content.trim();
        if (!text || text.length > 1000) throw new Error('Tin nhắn phải có từ 1 đến 1.000 ký tự.');
        await set(push(messagesRef(customerId)), { senderId: userId, senderRole, content: text, sentAt: guiLucNow() });
      },
      markReadByStaff(customerId, messages) {
        const latest = messages.reduce((id, message) => message.nguoiGuiId === customerId && message.id > id ? message.id : id, '');
        return latest ? runTransaction(ref(database, `${staffCursorsPath}/${customerId}`),
          (current) => !current || latest > current ? latest : undefined) : Promise.resolve();
      },
      close: () => deleteApp(app),
    };
  } catch (error) {
    await deleteApp(app);
    throw error;
  }
}
