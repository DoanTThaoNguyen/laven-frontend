// [TV1] Chat với khách (phía nhân viên) – giao diện theo demo chat của nhóm: chọn khách, xem và trả lời.
import { useEffect, useState } from 'react';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { Empty } from '../../components/ui.jsx';
import { MessageList, ChatInput } from '../../components/ChatWidget.jsx';
import { subscribeConversations, subscribeMessages, sendMessage, markReadByStaff } from '../../services/chatService.js';
import { useAuth } from '../../store/hooks.js';
import { initials } from '../../utils/format.js';
import { Link } from '../../router.jsx';

export default function ChatConsolePage() {
  const { user } = useAuth();
  const [convs, setConvs] = useState([]);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  useEffect(() => subscribeConversations(setConvs), []);
  useEffect(() => { if (!active && convs.length) setActive(convs[0].customerId); }, [convs, active]);
  useEffect(() => {
    if (!active) return undefined;
    markReadByStaff(active);
    return subscribeMessages(active, (m) => { setMessages(m); markReadByStaff(active); });
  }, [active]);
  const cur = convs.find((c) => c.customerId === active);

  return (
    <AdminLayout title="Chat với khách">
      <div className="alert alert-info mb-16 small"><Icon name="info" size={16} /> Giai đoạn giao diện: tin nhắn lưu trên trình duyệt. Mở 2 tab (một tab đăng nhập khách, một tab nhân viên) để thấy tin nhắn cập nhật ngay.</div>
      <div className="card chat-console">
        <div className="chat-list">
          <div className="card-header"><b>Hội thoại</b><span className="muted small">{convs.length}</span></div>
          {!convs.length && <div className="empty small">Chưa có khách nào nhắn tin.</div>}
          {convs.map((c) => (
            <div key={c.customerId} className={`chat-list-item ${c.customerId === active ? 'active' : ''}`} onClick={() => setActive(c.customerId)}>
              <span className="avatar accent">{initials(c.customer?.fullName || '?')}</span>
              <div className="flex-1" style={{ minWidth: 0 }}>
                <div className="row-between"><b className="small">{c.customer?.fullName || c.customerId}</b><span className="xs muted">{c.last.guiLuc.slice(11, 16)}</span></div>
                <div className="xs muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.last.nguoiGuiId === c.customerId ? '' : 'Bạn: '}{c.last.noiDung}</div>
              </div>
              {c.unread > 0 && c.customerId !== active && <span className="unread">{c.unread}</span>}
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {!cur ? <div className="flex-1" style={{ display: 'grid', placeItems: 'center' }}><Empty icon="chat" title="Chọn một hội thoại" /></div> : (
            <>
              <div className="card-header">
                <div className="row"><span className="avatar accent">{initials(cur.customer?.fullName)}</span><div><b>{cur.customer?.fullName}</b><div className="xs muted">{cur.customer?.email} · {cur.customerId}</div></div></div>
                <Link to={`/admin/customers/${cur.customerId}`} className="btn btn-outline btn-sm">Xem hồ sơ & đơn hàng</Link>
              </div>
              <MessageList messages={messages} meId={user.userId} customerId={cur.customerId} empty="Chưa có tin nhắn" />
              <ChatInput onSend={(t) => sendMessage(cur.customerId, user.userId, t)} />
            </>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
