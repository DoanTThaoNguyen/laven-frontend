import { deleteApp, initializeApp } from 'firebase/app';
import { inMemoryPersistence, initializeAuth, signInWithCustomToken } from 'firebase/auth';
import { getDatabase, onValue, push, ref, set } from 'firebase/database';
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
    const readThrough = new Map();
    const conversationUpdates = new Set();
    const messagesRef = (customerId) => ref(database, `chats/${customerId}/messages`);

    return {
      subscribeMessages(customerId, callback, onError) {
        return onValue(messagesRef(customerId), (snapshot) => callback(messagesFrom(snapshot.val())), onError);
      },
      subscribeConversations(callback, onError) {
        let chats = {};
        const emit = () => {
          const conversations = Object.entries(chats).flatMap(([customerId, chat]) => {
            const messages = messagesFrom(chat?.messages);
            const last = messages.at(-1);
            if (!last) return [];
            const unread = messages.filter((message) => message.nguoiGuiId === customerId
              && parseGuiLuc(message.guiLuc) > (readThrough.get(customerId) ?? 0)).length;
            return [{ customerId, customer: customers.get(customerId), last, unread }];
          });
          callback(conversations.sort((a, b) => parseGuiLuc(b.last.guiLuc) - parseGuiLuc(a.last.guiLuc)));
        };
        const unsubscribe = onValue(ref(database, 'chats'), (snapshot) => {
          chats = snapshot.val() ?? {};
          emit();
        }, onError);
        conversationUpdates.add(emit);
        return () => { unsubscribe(); conversationUpdates.delete(emit); };
      },
      async sendMessage(customerId, content) {
        const text = content.trim();
        if (!text || text.length > 1000) throw new Error('Tin nhắn phải có từ 1 đến 1.000 ký tự.');
        await set(push(messagesRef(customerId)), { senderId: userId, senderRole, content: text, sentAt: guiLucNow() });
      },
      markReadByStaff(customerId, messages) {
        const sentAt = messages.reduce((latest, message) => Math.max(latest, parseGuiLuc(message.guiLuc) || 0), 0);
        if (sentAt <= (readThrough.get(customerId) ?? 0)) return;
        readThrough.set(customerId, sentAt);
        conversationUpdates.forEach((emit) => emit());
      },
      close: () => deleteApp(app),
    };
  } catch (error) {
    await deleteApp(app);
    throw error;
  }
}
