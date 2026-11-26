// Bong bóng chatbot tư vấn chọn vali, túi, balo (UC40). Nằm phía trên bong bóng chat với nhân viên.
// Lịch sử hội thoại giữ trong sessionStorage (backend không lưu), mỗi lần hỏi gửi kèm 10 tin gần nhất.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon.jsx';
import { ErrorBox, ProductImage } from './ui.jsx';
import { Link, matchPath, useLocation } from '../router.jsx';
import { useAuth } from '../store/hooks.js';
import { askChatbot, getChatQuota } from '../services/chatbotService.js';
import { money } from '../utils/format.js';

const STORAGE_KEY = 'laven_advisor_history';
const SUGGESTIONS = ['Vali xách tay đi máy bay', 'Balo đi công tác 3 ngày', 'Vali nhẹ cho chuyến đi 1 tuần'];

function readHistory() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function SuggestedProduct({ product }) {
  return (
    <Link className="order-item-preview" to={`/products/${encodeURIComponent(product.productId)}`}>
      <span className="thumb order-item-thumb" aria-hidden="true"><ProductImage product={product} /></span>
      <span className="order-item-copy">
        <strong>{product.productName}</strong>
        <small className="muted">{money(product.finalPrice ?? product.minSalePrice)}</small>
      </span>
    </Link>
  );
}

function AdvisorPanel({ onClose }) {
  const { path } = useLocation();
  const productId = matchPath('/products/:id', path)?.id;
  const [messages, setMessages] = useState(readHistory);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [remaining, setRemaining] = useState(null);
  const body = useRef(null);

  useEffect(() => { getChatQuota().then((quota) => setRemaining(quota.remainingQuestions), () => {}); }, []);
  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-20)));
    body.current?.scrollTo(0, body.current.scrollHeight);
  }, [messages]);

  async function send(question) {
    const message = question.trim();
    if (!message || busy) return;
    setBusy(true);
    setError(null);
    const history = messages.map(({ role, content }) => ({ role, content }));
    setMessages((previous) => [...previous, { role: 'USER', content: message }]);
    setText('');
    try {
      const reply = await askChatbot(message, history, productId);
      setMessages((previous) => [...previous, { role: 'ASSISTANT', content: reply.answer, products: reply.suggestedProducts }]);
      setRemaining(reply.remainingQuestions);
    } catch (failure) {
      setMessages((previous) => previous.slice(0, -1));
      setText(message);
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="chat-panel" id="laven-advisor" style={{ bottom: 164, maxHeight: 'calc(100dvh - 180px)' }}>
      <div className="chat-head">
        <div className="avatar accent"><Icon name="star" size={18} /></div>
        <div className="flex-1">
          <div className="bold">Trợ lý chọn sản phẩm</div>
          <div className="xs" style={{ color: 'rgba(255,255,255,.8)' }}>
            {remaining == null ? 'Tư vấn vali, túi xách, balo' : `Còn ${remaining} câu hỏi hôm nay`}
          </div>
        </div>
        {messages.length > 0 && <button className="btn btn-ghost btn-icon" style={{ color: '#fff' }} onClick={() => setMessages([])} aria-label="Xóa cuộc trò chuyện"><Icon name="trash" size={18} /></button>}
        <button className="btn btn-ghost btn-icon" style={{ color: '#fff' }} onClick={onClose} aria-label="Đóng"><Icon name="x" /></button>
      </div>
      <div className="chat-body" ref={body}>
        {messages.length === 0 && (
          <div className="stack" style={{ margin: 'auto 0' }}>
            <p className="center muted small mb-0">Hỏi về kích thước, sức chứa, quy định hành lý, chất liệu hoặc ngân sách. Trợ lý không tư vấn chính sách đổi trả, giao hàng.</p>
            <div className="chips" style={{ justifyContent: 'center' }}>
              {SUGGESTIONS.map((suggestion) => <button key={suggestion} type="button" className="chip" onClick={() => send(suggestion)}>{suggestion}</button>)}
            </div>
          </div>
        )}
        {messages.map((message, index) => (
          <div key={index} className={`msg ${message.role === 'USER' ? 'me' : 'them'}`} style={{ whiteSpace: 'pre-line' }}>
            {(message.content || '').replace(/\*\*/g, '')}
            {message.products?.length > 0 && <div className="stack-sm mt-8">{message.products.map((product) => <SuggestedProduct key={product.productId} product={product} />)}</div>}
          </div>
        ))}
        {busy && <div className="msg them muted" role="status">Đang trả lời…</div>}
      </div>
      <ErrorBox error={error} />
      <form className="chat-input" onSubmit={(event) => { event.preventDefault(); send(text); }}>
        <input className="input" aria-label="Câu hỏi cho trợ lý" placeholder="Bạn cần tìm sản phẩm thế nào?" maxLength={500}
          value={text} disabled={busy} onChange={(event) => setText(event.target.value)} />
        <button className="btn btn-primary btn-icon" style={{ width: 40, height: 40 }} disabled={!text.trim() || busy} aria-label="Gửi"><Icon name="send" size={18} /></button>
      </form>
    </div>
  );
}

export default function AdvisorBot() {
  const { isStaff } = useAuth();
  const [open, setOpen] = useState(false);
  if (isStaff) return null;
  return createPortal(
    <div className="storefront-chat">
      {open && <AdvisorPanel onClose={() => setOpen(false)} />}
      <button type="button" className="chat-fab" style={{ bottom: 94 }} onClick={() => setOpen((previous) => !previous)}
        aria-expanded={open} aria-controls={open ? 'laven-advisor' : undefined} aria-label="Trợ lý chọn sản phẩm">
        <Icon name={open ? 'x' : 'star'} size={24} />
      </button>
    </div>,
    document.body,
  );
}
