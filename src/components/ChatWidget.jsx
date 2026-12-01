// [TV1] Bong bóng chat cho khách hàng (góc phải dưới) – giao diện theo demo chat của nhóm.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon.jsx';
import { useAuth } from '../store/hooks.js';
import { useChatConnection } from '../store/useChatConnection.js';
import { ErrorBox } from './ui.jsx';
import { navigate } from '../router.jsx';

function MessageList({ messages, customerId, staffView, empty, historyControls, onLoadOlder, seenThrough, sending }) {
  const ref = useRef(null);
  const lastLayout = useRef(null);
  const loadingHistory = useRef(false);
  const firstId = messages[0]?.id;
  const lastId = messages.at(-1)?.id;
  const isOutgoing = ({ nguoiGuiId }) => staffView ? nguoiGuiId !== customerId : nguoiGuiId === customerId;
  const lastOutgoingId = messages.findLast(isOutgoing)?.id;
  async function loadHistoryNearTop(body) {
    if (!onLoadOlder || loadingHistory.current || body.scrollTop > 100) return;
    loadingHistory.current = true;
    try {
      await onLoadOlder();
    } finally {
      loadingHistory.current = false;
    }
  }
  useLayoutEffect(() => {
    const body = ref.current;
    const previous = lastLayout.current;
    if (staffView && previous?.firstId && firstId < previous.firstId) {
      body.scrollTop += body.scrollHeight - previous.height;
    } else if (!previous || lastId !== previous.lastId) {
      body.scrollTop = body.scrollHeight;
    }
    lastLayout.current = { firstId, lastId, height: body.scrollHeight };
    if (body.scrollHeight <= body.clientHeight) void loadHistoryNearTop(body);
  });
  return (
    <div className="chat-body" ref={ref} onScroll={(event) => { void loadHistoryNearTop(event.currentTarget); }}>
      {historyControls}
      {messages.length === 0 && <div className="center muted small" style={{ margin: 'auto' }}>{empty}</div>}
      {messages.map((m, index) => {
        const outgoing = isOutgoing(m);
        const next = messages[index + 1];
        const minute = m.guiLuc.slice(0, 16);
        const senderChanged = Boolean(next) && m.nguoiGuiId !== next.nguoiGuiId;
        const showMinute = minute !== next?.guiLuc.slice(0, 16) || senderChanged;
        const showReceipt = !sending && m.id === lastOutgoingId;
        const showSender = staffView && outgoing && Boolean(m.nguoiGuiId);
        const showMeta = showMinute || showReceipt;
        return (
          <div key={m.id} className={`chat-message ${outgoing ? 'outgoing' : 'incoming'}`}>
            <div className={`msg ${outgoing ? 'me' : 'them'}`}>{m.noiDung}</div>
            {showMeta && (
              <div className="chat-message-meta">
                {showSender && <span>{m.nguoiGuiId}</span>}
                {showMinute && <span>{showSender ? ' · ' : ''}{minute}</span>}
                {showReceipt && <span aria-live="polite">
                  {(showSender || showMinute) && ' · '}
                  {m.id <= seenThrough ? 'Đã xem' : 'Đã gửi'}
                </span>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ChatInput({ onSend }) {
  const inputRef = useRef(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  async function submit(event) {
    event.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      await onSend(text);
      setText('');
    } catch (failure) {
      setError(failure);
    } finally {
      setSending(false);
      inputRef.current?.focus({ preventScroll: true });
    }
  }
  return (
    <>
      <ErrorBox error={error} />
      <form className="chat-input" onSubmit={submit}>
        <input ref={inputRef} className="input" aria-label="Nhập tin nhắn" placeholder="Nhập tin nhắn…" maxLength={1000} value={text} readOnly={sending} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-primary btn-icon" style={{ width: 40, height: 40 }} disabled={!text.trim() || sending} aria-label={sending ? 'Đang gửi' : 'Gửi'}><Icon name="send" size={18} /></button>
      </form>
    </>
  );
}

export function ChatThread({ client, customerId, messages, staffView = false, empty, historyControls, onLoadOlder }) {
  const [receipt, setReceipt] = useState(null);
  const [sending, setSending] = useState(false);
  useEffect(() => client.subscribePeerReadCursor(customerId, (id) => {
    setReceipt({ client, customerId, id });
  }), [client, customerId]);

  const seenThrough = receipt?.client === client && receipt?.customerId === customerId ? receipt.id : '';
  async function send(text) {
    setSending(true);
    try {
      await client.sendMessage(customerId, text);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <MessageList messages={messages} customerId={customerId} staffView={staffView} empty={empty}
        historyControls={historyControls} onLoadOlder={onLoadOlder} seenThrough={seenThrough} sending={sending} />
      <ChatInput onSend={send} />
    </>
  );
}

function CustomerChat({ user, client, error, messages }) {
  if (error) return <div className="chat-body"><ErrorBox error={error} /></div>;
  if (!client || !messages) return <div className="chat-body muted" role="status">Đang kết nối chat…</div>;
  return <ChatThread client={client} customerId={user.userId} messages={messages}
    empty="Xin chào! Bạn cần LAVEN tư vấn sản phẩm nào?" />;
}

function ShopChat({ user }) {
  const { client, error } = useChatConnection(user);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(null);
  const [readError, setReadError] = useState(null);
  const [visible, setVisible] = useState(() => !document.hidden);
  const userId = user?.userId;
  const [cursor, setCursor] = useState(null);
  const [cursorError, setCursorError] = useState(null);

  useEffect(() => {
    if (!client || !userId) return;
    setReadError(null);
    setCursor(null);
    setCursorError(null);
    const stopMessages = client.subscribeMessages(userId, setMessages, setReadError);
    const stopCursor = client.subscribeReadCursor(userId, setCursor, setCursorError);
    return () => { stopMessages(); stopCursor(); };
  }, [client, userId]);

  useEffect(() => {
    const onVisibility = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const incoming = cursor === null ? [] : (messages ?? [])
    .filter((message) => message.nguoiGuiId !== userId && message.id > cursor);
  const latestIncoming = incoming.reduce((id, message) => message.id > id ? message.id : id, '');
  useEffect(() => {
    if (!open || !visible || !client || !userId || !latestIncoming) return;
    let active = true;
    client.advanceReadCursor(userId, latestIncoming).then(
      () => { if (active) setCursorError(null); },
      (failure) => { if (active) setCursorError(failure); },
    );
    return () => { active = false; };
  }, [open, visible, client, userId, latestIncoming]);

  const unread = open && visible && !cursorError ? 0 : incoming.length;
  return (
    <>
      {open && (
        <div className="chat-panel" id="laven-customer-chat">
          <div className="chat-head">
            <div className="avatar accent"><Icon name="chat" size={18} /></div>
            <div className="flex-1">
              <div className="bold">Tư vấn LAVEN</div>
              <div className="xs" style={{ color: 'rgba(255,255,255,.8)' }}>Thường trả lời trong vài phút</div>
            </div>
            <button className="btn btn-ghost btn-icon" style={{ color: '#fff' }} onClick={() => setOpen(false)} aria-label="Đóng"><Icon name="x" /></button>
          </div>
          {user ? (
            <>
              {cursorError && <p className="small" role="status">Chưa đồng bộ được trạng thái đã đọc.</p>}
              <CustomerChat user={user} client={client} messages={messages} error={error || readError} />
            </>
          ) : (
            <div className="chat-body" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
              <Icon name="user" size={40} stroke={1.4} />
              <p className="muted">Đăng nhập để trò chuyện với nhân viên tư vấn và theo dõi lịch sử chat.</p>
              <button className="btn btn-primary" onClick={() => { setOpen(false); navigate('/login'); }}>Đăng nhập</button>
            </div>
          )}
        </div>
      )}
      <button type="button" className="chat-fab" onClick={() => setOpen((previous) => !previous)}
        aria-expanded={open} aria-controls={open ? 'laven-customer-chat' : undefined}
        aria-label={unread ? `Chat với LAVEN, ${unread} tin chưa đọc` : 'Chat với LAVEN'}>
        <Icon name={open ? 'x' : 'chat'} size={24} />
        {unread > 0 && <span className="chat-unread-count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </button>
    </>
  );
}

export default function ChatWidget() {
  const { user, isStaff } = useAuth();
  const customer = user?.role === 'CUSTOMER' ? user : null;
  return createPortal(
    <div className="storefront-chat customer-chat-widget">
      {isStaff ? (
        <button type="button" className="chat-fab" aria-label="Mở trang chat với khách"
          onClick={() => navigate('/admin/chat')}><Icon name="chat" size={24} /></button>
      ) : <ShopChat key={customer?.userId ?? 'guest'} user={customer} />}
    </div>,
    document.body,
  );
}
