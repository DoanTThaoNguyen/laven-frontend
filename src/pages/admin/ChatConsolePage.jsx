// [TV1] Chat với khách (phía nhân viên) – giao diện theo demo chat của nhóm: chọn khách, xem và trả lời.
import { useCallback, useEffect, useRef, useState } from 'react';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { Empty, ErrorBox } from '../../components/ui.jsx';
import { ChatThread } from '../../components/ChatWidget.jsx';
import { useChatConnection } from '../../store/useChatConnection.js';
import { USE_MOCK } from '../../api/http.js';
import { parseGuiLuc } from '../../services/chatService.js';
import { useAuth } from '../../store/hooks.js';
import { initials } from '../../utils/format.js';
import { Link, buildQuery, useLocation } from '../../router.jsx';
import { getCustomer } from '../../services/customerAdminService.js';

const MESSAGE_BATCH_SIZE = 10;

function mergeRecent(thread, recentMessages) {
  if (thread?.recentMessages === recentMessages) return thread;

  const firstId = recentMessages[0]?.id;
  // If the live window moved past all cached messages, restart from its new boundary.
  if (!thread || firstId > thread.messages.at(-1)?.id) {
    return { recentMessages, messages: recentMessages, hasMore: recentMessages.length === MESSAGE_BATCH_SIZE };
  }
  const older = thread.messages.filter(({ id }) => id < firstId);
  return { ...thread, recentMessages, messages: [...older, ...recentMessages] };
}

function ConversationPage({ client, cursor, onPage, onError }) {
  useEffect(() => client.subscribeConversations(
    (rows, next) => onPage(client, cursor, rows, next), onError, { before: cursor, messageLimit: MESSAGE_BATCH_SIZE },
  ), [client, cursor, onPage, onError]);
  return null;
}

export default function ChatConsolePage() {
  const { query } = useLocation();
  const { user } = useAuth();
  const { client, error } = useChatConnection(user);
  const [pagination, setPagination] = useState(null);
  const [conversationError, setConversationError] = useState(null);
  const [active, setActive] = useState(query.customer || null);
  const [targetCustomer, setTargetCustomer] = useState(null);
  useEffect(() => { setActive(query.customer || null); }, [query.customer]);
  const [customerSearch, setCustomerSearch] = useState(query.keyword || '');
  const [loadedClient, setLoadedClient] = useState(null);
  const [displayedProgress, setDisplayedProgress] = useState(0);
  const progressRef = useRef(0);
  const current = pagination?.client === client ? pagination : null;
  const cursors = current?.cursors ?? [null];
  const onPage = useCallback((connection, cursor, rows, next) => {
    setPagination((previous) => {
      const state = previous?.client === connection ? previous : { client: connection, cursors: [null], pages: {}, threads: {} };
      const threads = { ...state.threads };
      for (const { customerId, recentMessages } of rows) {
        threads[customerId] = mergeRecent(threads[customerId], recentMessages);
      }
      return { ...state, threads, pages: { ...state.pages, [cursor]: { rows, next } } };
    });
  }, []);
  const convs = current?.pages[null] ? [...new Map(cursors.flatMap((cursor) => current.pages[cursor]?.rows ?? [])
    .map((entry) => [entry.customerId, entry])).values()]
    .sort((a, b) => parseGuiLuc(b.last.guiLuc) - parseGuiLuc(a.last.guiLuc)) : null;
  const next = current?.pages[cursors.at(-1)]?.next;
  const search = customerSearch.trim().toLocaleLowerCase('vi');
  const filteredConvs = convs?.filter(({ customer, customerId }) =>
    [customer?.fullName, customerId, customer?.email, customer?.phone].some((value) => String(value ?? '').toLocaleLowerCase('vi').includes(search)));
  const loadingMore = cursors.length > 1 && !current?.pages[cursors.at(-1)];
  const loadMore = () => {
    if (!next) return;
    setPagination((state) => state?.client === client && !state.cursors.includes(next)
      ? { ...state, cursors: [...state.cursors, next] } : state);
  };
  const selectedId = active || convs?.[0]?.customerId;
  const missingConversation = Boolean(active && convs && !convs.some((entry) => entry.customerId === active));
  useEffect(() => {
    if (!client || !missingConversation) return;
    let live = true;
    getCustomer(active).then((customer) => {
      if (live) setTargetCustomer({ customerId: active, customer });
    }).catch((error) => { if (live) setConversationError(error); });
    const stop = client.subscribeMessages(active, (messages) => {
      if (!live) return;
      setPagination((state) => state?.client !== client ? state : {
        ...state, threads: { ...state.threads, [active]: mergeRecent(state.threads[active], messages) },
      });
    }, (error) => { if (live) setConversationError(error); }, { limit: MESSAGE_BATCH_SIZE });
    return () => { live = false; stop(); };
  }, [client, active, missingConversation]);
  useEffect(() => {
    if (!search || !next || loadingMore || conversationError) return;
    setPagination((state) => state?.client === client && !state.cursors.includes(next)
      ? { ...state, cursors: [...state.cursors, next] } : state);
  }, [search, next, loadingMore, conversationError, client]);
  useEffect(() => {
    if (selectedId) setActive(selectedId);
  }, [selectedId]);
  const cur = convs?.find((c) => c.customerId === selectedId)
    || (targetCustomer?.customerId === selectedId ? targetCustomer : null);
  const customerName = cur?.customer?.fullName?.trim();
  const currentThread = current?.threads[selectedId];

  async function loadOlder() {
    const oldestId = currentThread?.messages[0]?.id;
    if (!oldestId || currentThread.loadingOlder || !currentThread.hasMore) return;
    const request = {};
    const updateThread = (update) => setPagination((state) => {
      if (state?.client !== client) return state;
      const thread = state.threads[selectedId];
      if (!thread) return state;
      const updated = update(thread);
      return updated === thread ? state : { ...state, threads: { ...state.threads, [selectedId]: updated } };
    });
    updateThread((thread) => ({ ...thread, loadingOlder: request, olderError: null }));
    try {
      const older = await client.loadOlderMessages(selectedId, oldestId, MESSAGE_BATCH_SIZE);
      updateThread((thread) => {
        if (thread.loadingOlder !== request) return thread;
        const before = thread.messages[0].id;
        return { ...thread, messages: [...older.filter(({ id }) => id < before), ...thread.messages],
          hasMore: older.length === MESSAGE_BATCH_SIZE, loadingOlder: null };
      });
    } catch (error) {
      updateThread((thread) => thread.loadingOlder === request ? { ...thread, olderError: error, loadingOlder: null } : thread);
    }
  }
  const progress = !client ? 0 : !convs ? 33 : selectedId && !currentThread?.messages ? 67 : 100;
  const loadError = error || conversationError;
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
  const recentMessages = cur?.recentMessages;
  const readThrough = cur?.readThrough;
  useEffect(() => {
    if (!client || showLoading || !recentMessages?.some(
      ({ id, nguoiGuiId }) => nguoiGuiId === selectedId && id > readThrough,
    )) return;
    const markVisible = () => {
      if (!document.hidden) Promise.resolve(client.markReadByStaff(selectedId, recentMessages)).catch(setConversationError);
    };
    markVisible();
    document.addEventListener('visibilitychange', markVisible);
    return () => document.removeEventListener('visibilitychange', markVisible);
  }, [client, selectedId, recentMessages, readThrough, showLoading]);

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
          <div className="chat-customer-search">
            <input id="chat-customer-search" className="input" type="search" aria-label="Tìm khách hàng theo tên, mã, email hoặc số điện thoại" placeholder="Tên, mã, email hoặc số điện thoại"
              value={customerSearch} onChange={(event) => setCustomerSearch(event.target.value)} />
          </div>
          <div className="chat-list">
            {convs?.length === 0 && <div className="empty small">Chưa có khách nào nhắn tin.</div>}
            {convs?.length > 0 && filteredConvs?.length === 0 && <div className="empty small" role="status">{next || loadingMore ? 'Đang tìm khách hàng…' : 'Không tìm thấy khách hàng.'}</div>}
            {filteredConvs?.map((c) => (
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
                <Link to={'/admin/customers/' + encodeURIComponent(cur.customerId) + buildQuery({ returnTo: '/admin/chat' + buildQuery({ customer: cur.customerId, keyword: customerSearch }) })} className="btn btn-outline btn-sm">Xem hồ sơ</Link>
              </div>
              {!currentThread?.messages ? <div className="chat-body muted" role="status">Đang tải tin nhắn…</div> : (
                    <ChatThread key={cur.customerId} client={client} messages={currentThread.messages}
                      customerId={cur.customerId} staffView empty="Chưa có tin nhắn. Hãy gửi tin nhắn đầu tiên."
                      onLoadOlder={currentThread.hasMore && !currentThread.loadingOlder && !currentThread.olderError ? loadOlder : undefined}
                      historyControls={(currentThread.loadingOlder || currentThread.olderError) && (
                        <div className="center">
                          {currentThread.loadingOlder && <span className="small muted" role="status">Đang tải tin nhắn cũ…</span>}
                          <ErrorBox error={currentThread.olderError} />
                          {currentThread.olderError && <button type="button" className="btn btn-ghost btn-sm" onClick={loadOlder}>Thử lại</button>}
                        </div>
                      )} />
                )}
            </>
          )}
        </div>
      </div>}
    </AdminLayout>
  );
}
