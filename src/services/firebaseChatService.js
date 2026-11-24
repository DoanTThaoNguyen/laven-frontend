import { deleteApp, initializeApp } from 'firebase/app';
import { inMemoryPersistence, initializeAuth, signInWithCustomToken } from 'firebase/auth';
import { endBefore, getDatabase, limitToLast, onValue, orderByKey, push, query, ref, runTransaction, set } from 'firebase/database';
import http from '../api/http.js';
import { guiLucNow, parseGuiLuc } from './chatService.js';

let connectionId = 0;

function messagesFrom(value) {
  return Object.entries(value ?? {}).flatMap(([id, item]) => {
    // The existing database may contain messages from the earlier demo schema.
    const { senderId, senderRole, content, sentAt, nguoiGuiId, noiDung, guiLuc } = item ?? {};
    const message = { id, nguoiGuiId: senderId ?? nguoiGuiId, senderRole, noiDung: content ?? noiDung, guiLuc: sentAt ?? guiLuc };
    return typeof message.nguoiGuiId === 'string' && typeof message.noiDung === 'string' && typeof message.guiLuc === 'string'
      ? [message] : [];
  }).sort((a, b) => parseGuiLuc(a.guiLuc) - parseGuiLuc(b.guiLuc) || a.id.localeCompare(b.id));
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
    const cursorsPath = `chatReadCursors/${userId}`;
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
      subscribeMessages(customerId, callback, onError) {
        return onValue(messagesRef(customerId), (snapshot) => callback(messagesFrom(snapshot.val())), onError);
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
      advanceReadCursor: advanceCursor,
      subscribeConversations(callback, onError, { before, includeCustomers = true } = {}) {
        let chats;
        let cursors;
        let active = true;
        const requested = new Set();
        const emit = () => {
          if (!active || !chats || !cursors) return;
          const localCursors = readLocal();
          const conversations = chats.flatMap(([customerId, chat]) => {
            const messages = messagesFrom(chat?.messages);
            const last = messages.at(-1);
            if (!last) return [];
            const remote = cursors[customerId] ?? '';
            const local = localCursors[customerId] ?? '';
            const readThrough = local > remote ? local : remote;
            const unread = messages.filter((message) => message.nguoiGuiId === customerId && message.id > readThrough).length;
            return [{ customerId, customer: customers.get(customerId), last, unread }];
          });
          callback(conversations, chats.length === 10 ? chats[0][0] : null);
        };
        const constraints = before ? [orderByKey(), endBefore(before), limitToLast(10)] : [orderByKey(), limitToLast(10)];
        const stopChats = onValue(query(ref(database, 'chats'), ...constraints), (snapshot) => {
          chats = [];
          snapshot.forEach((child) => { chats.push([child.key, child.val()]); });
          emit();
          const ids = includeCustomers ? chats.map(([id]) => id).filter((id) => !customers.has(id) && !requested.has(id)) : [];
          if (!ids.length) return;
          ids.forEach((id) => requested.add(id));
          http.get('/api/chat/customers', { params: { ids: ids.join(',') } }).then((rows) => {
            rows.forEach((customer) => customers.set(customer.userId, customer));
            emit();
          }).catch((error) => { if (active) onError?.(error); });
        }, onError);
        const stopLocal = subscribeLocal(emit);
        const stopCursors = onValue(ref(database, cursorsPath), (snapshot) => {
          cursors = snapshot.val() ?? {};
          emit();
        }, (error) => {
          if (!denied(error)) { onError?.(error); return; }
          cursors = {};
          emit();
        });
        return () => { active = false; stopChats(); stopCursors(); stopLocal(); };
      },
      async sendMessage(customerId, content) {
        const text = content.trim();
        if (!text || text.length > 1000) throw new Error('Tin nhắn phải có từ 1 đến 1.000 ký tự.');
        await set(push(messagesRef(customerId)), { senderId: userId, senderRole, content: text, sentAt: guiLucNow() });
      },
      markReadByStaff(customerId, messages) {
        const latest = messages.reduce((id, message) => message.nguoiGuiId === customerId && message.id > id ? message.id : id, '');
        return latest ? advanceCursor(customerId, latest) : Promise.resolve();
      },
      close: () => deleteApp(app),
    };
  } catch (error) {
    await deleteApp(app);
    throw error;
  }
}
