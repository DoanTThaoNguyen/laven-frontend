// [TV1] Bong bóng chat cho khách hàng (góc phải dưới) – giao diện theo demo chat của nhóm.
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';
import { useAuth } from '../store/hooks.js';
import { subscribeMessages, sendMessage } from '../services/chatService.js';
import { navigate } from '../router.jsx';

export function MessageList({ messages, meId, customerId, empty }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.scrollTo(0, ref.current.scrollHeight); }, [messages.length]);
  return (
    <div className="chat-body" ref={ref}>
      {messages.length === 0 && <div className="center muted small" style={{ margin: 'auto' }}>{empty}</div>}
      {messages.map((m) => (
        <div key={m.id} className={`msg ${m.nguoiGuiId === meId ? 'me' : 'them'}`}>
          {m.noiDung}
          <div className="meta">{m.nguoiGuiId === customerId ? 'Khách hàng' : 'Nhân viên'} · {m.guiLuc}</div>
        </div>
      ))}
    </div>
  );
}

export function ChatInput({ onSend }) {
  const [text, setText] = useState('');
  return (
    <form className="chat-input" onSubmit={(e) => { e.preventDefault(); onSend(text); setText(''); }}>
      <input className="input" placeholder="Nhập tin nhắn…" value={text} onChange={(e) => setText(e.target.value)} />
      <button className="btn btn-primary btn-icon" style={{ width: 40, height: 40 }} disabled={!text.trim()} aria-label="Gửi"><Icon name="send" size={18} /></button>
    </form>
  );
}

export default function ChatWidget() {
  const { user, isCustomer } = useAuth();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  useEffect(() => (isCustomer ? subscribeMessages(user.userId, setMessages) : undefined), [isCustomer, user]);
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
            <>
              <MessageList messages={messages} meId={user.userId} customerId={user.userId} empty="Xin chào! Bạn cần LAVEN tư vấn sản phẩm nào?" />
              <ChatInput onSend={(t) => sendMessage(user.userId, user.userId, t, { fullName: user.fullName, email: user.email })} />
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
      <button className="chat-fab" onClick={() => setOpen(!open)} aria-label="Chat với LAVEN">
        <Icon name={open ? 'x' : 'chat'} size={24} />
      </button>
    </>
  );
}
