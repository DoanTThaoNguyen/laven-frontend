// [TV1] Chat với khách (phía nhân viên) – giao diện theo demo chat của nhóm: chọn khách, xem và trả lời.
import { useEffect, useState } from 'react';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { Empty, ErrorBox } from '../../components/ui.jsx';
import { MessageList, ChatInput } from '../../components/ChatWidget.jsx';
import { useChatConnection } from '../../store/useChatConnection.js';
import { USE_MOCK } from '../../api/http.js';
import { useAuth } from '../../store/hooks.js';
import { initials } from '../../utils/format.js';
import { Link } from '../../router.jsx';

export default function ChatConsolePage() {
  const { user } = useAuth();
  const { client, error } = useChatConnection(user);
  const [convs, setConvs] = useState(null);
  const [conversationError, setConversationError] = useState(null);
  const [thread, setThread] = useState(null);
  const [active, setActive] = useState(null);
  useEffect(() => {
    if (client) return client.subscribeConversations(setConvs, setConversationError);
  }, [client]);
  const selectedId = convs?.some((entry) => entry.customerId === active) ? active : convs?.[0]?.customerId;
  useEffect(() => {
    if (!client || !selectedId) return;
    return client.subscribeMessages(selectedId, (messages) => {
      setThread({ id: selectedId, messages });
      client.markReadByStaff(selectedId, messages);
    }, (error) => setThread({ id: selectedId, error }));
  }, [client, selectedId]);
  const cur = convs?.find((c) => c.customerId === selectedId);
  const customerName = cur?.customer?.fullName?.trim();
  const currentThread = thread?.id === selectedId ? thread : null;

  return (
    <AdminLayout title="Chat với khách">
      {USE_MOCK && <div className="alert alert-info mb-16 small"><Icon name="info" size={16} /> Chế độ mẫu: tin nhắn lưu trên trình duyệt.</div>}
      <ErrorBox error={error || conversationError} />
      <div className="card chat-console">
        <div className="chat-list">
          <div className="card-header"><b>Hội thoại</b><span className="muted small">{convs?.length ?? '—'}</span></div>
          {!convs && !error && !conversationError && <div className="empty small" role="status">Đang kết nối chat…</div>}
          {convs?.length === 0 && <div className="empty small">Chưa có khách nào nhắn tin.</div>}
          {convs?.map((c) => (
            <button type="button" key={c.customerId} className={`chat-list-item ${c.customerId === selectedId ? 'active' : ''}`} aria-pressed={c.customerId === selectedId} onClick={() => setActive(c.customerId)}>
              <span className="avatar accent">{initials(c.customer?.fullName || '?')}</span>
              <div className="flex-1" style={{ minWidth: 0 }}>
                <div className="row-between"><b className="small">{c.customer?.fullName?.trim() || 'Chưa có tên trong hồ sơ'}</b><span className="xs muted">{c.last.guiLuc.slice(11, 16)}</span></div>
                <div className="xs muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.last.nguoiGuiId === user.userId ? 'Bạn: ' : ''}{c.last.noiDung}</div>
              </div>
              {c.unread > 0 && c.customerId !== selectedId && <span className="unread">{c.unread}</span>}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {!cur ? <div className="flex-1" style={{ display: 'grid', placeItems: 'center' }}><Empty icon="chat" title="Chọn một hội thoại" /></div> : (
            <>
              <div className="card-header">
                <div className="row"><span className="avatar accent">{initials(customerName || '?')}</span><b>{customerName || 'Chưa có tên trong hồ sơ'}</b></div>
                <Link to={`/admin/customers/${cur.customerId}`} className="btn btn-outline btn-sm">Xem hồ sơ & đơn hàng</Link>
              </div>
              {currentThread?.error ? <ErrorBox error={currentThread.error} /> : !currentThread?.messages
                ? <div className="chat-body muted" role="status">Đang tải tin nhắn…</div> : (
                  <>
                    <MessageList messages={currentThread.messages} customerId={cur.customerId} customerName={customerName} staffView empty="Chưa có tin nhắn" />
                    <ChatInput key={cur.customerId} onSend={(text) => client.sendMessage(cur.customerId, text)} />
                  </>
                )}
            </>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
