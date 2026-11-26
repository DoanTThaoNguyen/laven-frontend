// [TV1] Chat với khách (phía nhân viên) – giao diện theo demo chat của nhóm: chọn khách, xem và trả lời.
import { useCallback, useEffect, useRef, useState } from 'react';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { Empty, ErrorBox } from '../../components/ui.jsx';
import { MessageList, ChatInput } from '../../components/ChatWidget.jsx';
import { useChatConnection } from '../../store/useChatConnection.js';
import { USE_MOCK } from '../../api/http.js';
import { parseGuiLuc } from '../../services/chatService.js';
import { useAuth } from '../../store/hooks.js';
import { initials } from '../../utils/format.js';
import { Link } from '../../router.jsx';

const FIRST_MESSAGES = 20;
const OLDER_MESSAGES = 10;

function ConversationPage({ client, cursor, onPage, onError }) {
  useEffect(() => client.subscribeConversations(
    (rows, next) => onPage(client, cursor, rows, next), onError, { before: cursor },
  ), [client, cursor, onPage, onError]);
  return null;
}

export default function ChatConsolePage() {
  const { user } = useAuth();
  const { client, error } = useChatConnection(user);
  const [pagination, setPagination] = useState(null);
  const [conversationError, setConversationError] = useState(null);
  const [thread, setThread] = useState(null);
  const [active, setActive] = useState(null);
  const [loadedClient, setLoadedClient] = useState(null);
  const [displayedProgress, setDisplayedProgress] = useState(0);
  const progressRef = useRef(0);
  const current = pagination?.client === client ? pagination : null;
  const cursors = current?.cursors ?? [null];
  const onPage = useCallback((connection, cursor, rows, next) => {
    setPagination((previous) => {
      const state = previous?.client === connection ? previous : { client: connection, cursors: [null], pages: {} };
      return { ...state, pages: { ...state.pages, [cursor]: { rows, next } } };
    });
  }, []);
  const convs = current?.pages[null] ? [...new Map(cursors.flatMap((cursor) => current.pages[cursor]?.rows ?? [])
    .map((entry) => [entry.customerId, entry])).values()]
    .sort((a, b) => parseGuiLuc(b.last.guiLuc) - parseGuiLuc(a.last.guiLuc)) : null;
  const next = current?.pages[cursors.at(-1)]?.next;
  const loadingMore = cursors.length > 1 && !current?.pages[cursors.at(-1)];
  const loadMore = () => {
    if (!next) return;
    setPagination((state) => state?.client === client && !state.cursors.includes(next)
      ? { ...state, cursors: [...state.cursors, next] } : state);
  };
  const selectedId = convs?.some((entry) => entry.customerId === active) ? active : convs?.[0]?.customerId;
  useEffect(() => {
    if (!client || !selectedId) return;
    setActive(selectedId);
    const subscription = {};
    setThread({ client, id: selectedId, subscription });
    return client.subscribeMessages(selectedId, (messages) => {
      setThread((previous) => {
        if (previous?.subscription !== subscription) return previous;
        const oldestLiveId = messages[0]?.id;
        const older = oldestLiveId ? (previous.messages ?? []).filter(({ id }) => id < oldestLiveId) : [];
        return { ...previous, messages: [...older, ...messages], hasMore: previous.hasMore ?? (messages.length === FIRST_MESSAGES) };
      });
    }, (error) => setThread((previous) => previous?.subscription === subscription ? { ...previous, error } : previous),
    { limit: FIRST_MESSAGES });
  }, [client, selectedId]);
  const cur = convs?.find((c) => c.customerId === selectedId);
  const customerName = cur?.customer?.fullName?.trim();
  const currentThread = thread?.client === client && thread?.id === selectedId ? thread : null;
  async function loadOlder() {
    const { subscription, messages, loadingOlder } = currentThread;
    if (loadingOlder || !messages.length) return;
    setThread((previous) => ({ ...previous, loadingOlder: true, olderError: null }));
    try {
      const older = await client.loadOlderMessages(selectedId, messages[0].id, OLDER_MESSAGES);
      setThread((previous) => {
        if (previous?.subscription !== subscription) return previous;
        const oldestId = previous.messages[0]?.id;
        return { ...previous, messages: [...older.filter(({ id }) => id < oldestId), ...previous.messages],
          hasMore: older.length === OLDER_MESSAGES, loadingOlder: false };
      });
    } catch (error) {
      setThread((previous) => previous?.subscription === subscription
        ? { ...previous, olderError: error, loadingOlder: false } : previous);
    }
  }
  const progress = !client ? 0 : !convs ? 33 : selectedId && !currentThread?.messages ? 67 : 100;
  const loadError = error || conversationError || currentThread?.error;
  const showLoading = Boolean(user && (!client || loadedClient !== client) && !loadError);
  const loadingLabel = !client ? 'Đang kết nối chat…'
    : !convs ? 'Đang tải danh sách hội thoại…'
      : displayedProgress < 100 ? 'Đang tải tin nhắn…' : 'Chat đã sẵn sàng';
  useEffect(() => {
    const updateProgress = (value) => {
      progressRef.current = value;
      setDisplayedProgress(Math.floor(value));
    };
    if (!showLoading || progress < progressRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      updateProgress(showLoading ? progress : 0);
      return;
    }
    const start = progressRef.current;
    if (start === progress) return;
    const startedAt = performance.now();
    let frame;
    const animate = (now) => {
      const elapsed = Math.min(1, (now - startedAt) / 320);
      const eased = 1 - (1 - elapsed) ** 3;
      updateProgress(elapsed === 1 ? progress : start + (progress - start) * eased);
      if (elapsed < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [progress, showLoading]);
  useEffect(() => {
    if (!showLoading || progress !== 100 || displayedProgress !== 100) return;
    const timer = setTimeout(() => setLoadedClient(client), 180);
    return () => clearTimeout(timer);
  }, [client, displayedProgress, progress, showLoading]);
  useEffect(() => {
    if (!client || !currentThread?.messages) return;
    const markVisible = () => {
      if (!document.hidden) Promise.resolve(client.markReadByStaff(selectedId, currentThread.messages)).catch(setConversationError);
    };
    markVisible();
    document.addEventListener('visibilitychange', markVisible);
    return () => document.removeEventListener('visibilitychange', markVisible);
  }, [client, selectedId, currentThread]);

  return (
    <AdminLayout title="Chat với khách" chatUnread={convs?.reduce((sum, { unread }) => sum + unread, 0) ?? 0}>
      {USE_MOCK && <div className="alert alert-info mb-16 small"><Icon name="info" size={16} /> Chế độ mẫu: tin nhắn lưu trên trình duyệt.</div>}
      <ErrorBox error={error || conversationError} />
      {client && cursors.map((cursor) => <ConversationPage key={cursor ?? 'initial'} client={client} cursor={cursor} onPage={onPage} onError={setConversationError} />)}
      {showLoading ? (
        <div className="card chat-loading">
          <div className="chat-loading-content">
            <div className="row-between">
              <span id="chat-loading-label" role="status">{loadingLabel}</span>
              <strong aria-hidden="true">{displayedProgress}%</strong>
            </div>
            <progress aria-labelledby="chat-loading-label" value={displayedProgress} max={100} />
          </div>
        </div>
      ) : <div className="card chat-console">
        <section className="chat-conversations" aria-label="Hội thoại">
          <div className="card-header"><b>Hội thoại</b><span className="muted small">{convs?.length ?? '—'}</span></div>
          <div className="chat-list" onScroll={(event) => {
            const list = event.currentTarget;
            if (list.scrollHeight - list.scrollTop - list.clientHeight <= 48) loadMore();
          }}>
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
            {loadingMore && !conversationError && <div className="center small muted" role="status">Đang tải thêm hội thoại…</div>}
            {next && !cursors.includes(next) && <div className="center"><button type="button" className="btn btn-ghost btn-sm" onClick={loadMore}>Xem thêm hội thoại</button></div>}
          </div>
        </section>
        <div className="chat-thread">
          {!cur ? <div className="flex-1" style={{ display: 'grid', placeItems: 'center' }}><Empty icon="chat" title="Chọn một hội thoại" /></div> : (
            <>
              <div className="card-header">
                <div className="row"><span className="avatar accent">{initials(customerName || '?')}</span><b>{customerName || 'Chưa có tên trong hồ sơ'}</b></div>
                <Link to={`/admin/customers/${cur.customerId}`} className="btn btn-outline btn-sm">Xem hồ sơ</Link>
              </div>
              {currentThread?.error ? <ErrorBox error={currentThread.error} /> : !currentThread?.messages
                ? <div className="chat-body muted" role="status">Đang tải tin nhắn…</div> : (
                  <>
                    <MessageList key={cur.customerId} messages={currentThread.messages} customerId={cur.customerId} customerName={customerName} staffView empty="Chưa có tin nhắn"
                      historyControls={currentThread.hasMore && (
                        <div className="center">
                          <button type="button" className="btn btn-ghost btn-sm" onClick={loadOlder} disabled={currentThread.loadingOlder}>
                            {currentThread.loadingOlder ? 'Đang tải…' : 'Tải tin nhắn cũ hơn'}
                          </button>
                          <ErrorBox error={currentThread.olderError} />
                        </div>
                      )} />
                    <ChatInput key={cur.customerId} onSend={(text) => client.sendMessage(cur.customerId, text)} />
                  </>
                )}
            </>
          )}
        </div>
      </div>}
    </AdminLayout>
  );
}
