// [TV1] Bong bóng chat cho khách hàng (góc phải dưới) – giao diện theo demo chat của nhóm.
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';
import { useAuth } from '../store/hooks.js';
import { useChatConnection } from '../store/useChatConnection.js';
import { ErrorBox } from './ui.jsx';
import { navigate } from '../router.jsx';

const senderLabels = { CUSTOMER: 'Khách hàng', STAFF: 'Nhân viên', ADMIN: 'Quản trị viên' };

export function MessageList({ messages, meId, customerId, customerName, staffView = false, empty }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.scrollTo(0, ref.current.scrollHeight); }, [messages.length]);
  return (
    <div className="chat-body" ref={ref}>
      {messages.length === 0 && <div className="center muted small" style={{ margin: 'auto' }}>{empty}</div>}
      {messages.map((m) => {
        const fromCustomer = m.nguoiGuiId === customerId;
        const outgoing = staffView ? !fromCustomer : m.nguoiGuiId === meId;
        const senderName = (fromCustomer && customerName) || senderLabels[m.senderRole]
          || (fromCustomer ? 'Khách hàng' : 'Nhân viên');
        return (
          <div key={m.id} className={`msg ${outgoing ? 'me' : 'them'}`}>
            {m.noiDung}
            <div className="meta">{senderName} · {m.guiLuc}</div>
          </div>
        );
      })}
    </div>
  );
}

export function ChatInput({ onSend }) {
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
    }
  }
  return (
    <>
      <ErrorBox error={error} />
      <form className="chat-input" onSubmit={submit}>
        <input className="input" aria-label="Nhập tin nhắn" placeholder="Nhập tin nhắn…" maxLength={1000} value={text} disabled={sending} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-primary btn-icon" style={{ width: 40, height: 40 }} disabled={!text.trim() || sending} aria-label={sending ? 'Đang gửi' : 'Gửi'}><Icon name="send" size={18} /></button>
      </form>
    </>
  );
}

function CustomerChat({ user }) {
  const { client, error } = useChatConnection(user);
  const [messages, setMessages] = useState(null);
  const [readError, setReadError] = useState(null);
  useEffect(() => {
    if (client) return client.subscribeMessages(user.userId, setMessages, setReadError);
  }, [client, user.userId]);

  if (error || readError) return <div className="chat-body"><ErrorBox error={error || readError} /></div>;
  if (!client || !messages) return <div className="chat-body muted" role="status">Đang kết nối chat…</div>;
  return (
    <>
      <MessageList messages={messages} meId={user.userId} customerId={user.userId} empty="Xin chào! Bạn cần LAVEN tư vấn sản phẩm nào?" />
      <ChatInput onSend={(text) => client.sendMessage(user.userId, text)} />
    </>
  );
}

export default function ChatWidget() {
  const { user, isCustomer } = useAuth();
  const [open, setOpen] = useState(false);
  if (user && !isCustomer) return null;   // Staff/Admin dùng trang Chat trong khu quản lý
  return (
    <>
      {open && (
        <div className="chat-panel">
          <div className="chat-head">
            <div className="avatar accent"><Icon name="chat" size={18} /></div>
            <div className="flex-1">
              <div className="bold">Tư vấn LAVEN</div>
              <div className="xs" style={{ color: 'rgba(255,255,255,.8)' }}>Thường trả lời trong vài phút</div>
            </div>
            <button className="btn btn-ghost btn-icon" style={{ color: '#fff' }} onClick={() => setOpen(false)} aria-label="Đóng"><Icon name="x" /></button>
          </div>
          {isCustomer ? (
            <CustomerChat key={user.userId} user={user} />
          ) : (
            <div className="chat-body" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
              <Icon name="user" size={40} stroke={1.4} />
              <p className="muted">Đăng nhập để trò chuyện với nhân viên tư vấn và theo dõi lịch sử chat.</p>
              <button className="btn btn-primary" onClick={() => { setOpen(false); navigate('/login'); }}>Đăng nhập</button>
            </div>
          )}
        </div>
      )}
      <button className="chat-fab" onClick={() => setOpen(!open)} aria-label="Chat với LAVEN">
        <Icon name={open ? 'x' : 'chat'} size={24} />
      </button>
    </>
  );
}
