// [TV1] DASHBOARD – màn hình tổng quan khi nhân viên vào trang quản trị:
// chỉ số hôm nay, việc cần xử lý, đơn mới nhất, doanh thu, đơn theo trạng thái, hỗ trợ chat, cảnh báo kho.
// (Số liệu phân tích chi tiết theo khoảng thời gian nằm ở trang Thống kê – StatisticsPage.jsx)
import { useState, useEffect } from 'react';
import { Link, navigate } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, ErrorBox, ProductImage, OrderStatusBadge, PaymentBadge } from '../../components/ui.jsx';
import { BarChart, short } from '../../components/Charts.jsx';
import { useAuth } from '../../store/hooks.js';
import { useChatConnection } from '../../store/useChatConnection.js';
import { getDashboard } from '../../services/dashboardService.js';
import { money, fmtDateTime, ORDER_STATUS, initials } from '../../utils/format.js';

function greeting() {
  const h = new Date().getHours();
  return h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
}

export default function DashboardPage() {
  const [refreshKey, setRefreshKey] = useState(0);
  const reload = () => setRefreshKey((k) => k + 1);
  const { data: s, loading, error } = useAsync(() => getDashboard(), [refreshKey]);
  const { user } = useAuth();

  // Kết nối chat realtime / mock để theo dõi tin nhắn cần hỗ trợ
  const { client } = useChatConnection(user);
  const [convs, setConvs] = useState(null);

  useEffect(() => {
    if (client) return client.subscribeConversations(setConvs, () => {});
  }, [client]);

  const unreadChatCount = convs?.reduce((acc, c) => acc + (c.unread || 0), 0) || 0;
  const recentChat = convs?.[0];

  return (
    <AdminLayout
      title="Dashboard"
      actions={
        <div className="row" style={{ gap: 8 }}>
          <button type="button" onClick={reload} className="btn btn-outline btn-sm" title="Tải lại số liệu">
            <Icon name="refresh" size={15} /> Làm mới
          </button>
          <Link to="/admin/statistics" className="btn btn-outline btn-sm">
            <Icon name="chart" size={15} /> Xem thống kê chi tiết
          </Link>
        </div>
      }
    >
      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : (
        <div className="stack" style={{ gap: 20 }}>
          {/* ---- Lời chào & Thao tác nhanh ---- */}
          <div className="stack-sm">
            <div className="row-between wrap" style={{ gap: 12 }}>
              <div>
                <h2 className="page-title mb-0" style={{ fontSize: 24 }}>
                  {greeting()}, {user?.fullName?.split(' ').slice(-1)[0] || 'bạn'}
                </h2>
                <div className="muted small mt-4">
                  Hôm nay có <b>{s.today?.orders || 0}</b> đơn mới ({money(s.today?.amount || 0)}). Dưới đây là các tác vụ cần bạn theo dõi và xử lý.
                </div>
              </div>
            </div>

            {/* Thanh lối tắt thao tác nhanh */}
            <div className="card toolbar" style={{ background: 'var(--surface)', borderRadius: 10, padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
                <span className="xs muted bold" style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}>Thao tác nhanh:</span>
                <Link to="/admin/products" className="btn btn-outline btn-sm">
                  <Icon name="plus" size={14} /> Thêm sản phẩm
                </Link>
                <Link to="/admin/inventory" className="btn btn-outline btn-sm">
                  <Icon name="layers" size={14} /> Kiểm kho & Nhập hàng
                </Link>
                <Link to="/admin/promotions" className="btn btn-outline btn-sm">
                  <Icon name="tag" size={14} /> Khuyến mãi
                </Link>
                <Link to="/admin/chat" className="btn btn-outline btn-sm">
                  <Icon name="chat" size={14} /> Chat CSKH {unreadChatCount > 0 && <span className="badge badge-danger" style={{ marginLeft: 4, padding: '1px 6px', fontSize: 11 }}>{unreadChatCount}</span>}
                </Link>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <Link to="/admin/statistics" className="small link row" style={{ gap: 4 }}>
                  <Icon name="chart" size={14} /> Báo cáo chuyên sâu →
                </Link>
              </div>
            </div>
          </div>

          {/* ---- 4 Chỉ số nhanh hôm nay ---- */}
          <div className="grid-4">
            <div className="card stat-card">
              <div className="k">
                <span className="stat-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent-dark)' }}>
                  <Icon name="trend" size={18} />
                </span>
                Doanh thu hôm nay
              </div>
              <div className="v">{money(s.today?.amount || 0)}</div>
              <div className="d">{s.today?.orders || 0} đơn phát sinh trong ngày</div>
            </div>

            <Link to="/admin/orders?status=PENDING" className="card stat-card" style={{ display: 'block' }}>
              <div className="k">
                <span className="stat-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
                  <Icon name="receipt" size={18} />
                </span>
                Đơn hàng mới hôm nay
              </div>
              <div className="v">{s.today?.orders || 0}</div>
              <div className="d">{s.todo?.pending || 0} đơn đang chờ duyệt →</div>
            </Link>

            <Link to="/admin/customers" className="card stat-card" style={{ display: 'block' }}>
              <div className="k">
                <span className="stat-icon" style={{ background: 'var(--navy-50)', color: 'var(--navy-800)' }}>
                  <Icon name="users" size={18} />
                </span>
                Khách hàng
              </div>
              <div className="v">{s.totalCustomers ?? '—'}</div>
              <div className="d">Hồ sơ & tài khoản khách hàng →</div>
            </Link>

            <Link to="/admin/chat" className="card stat-card" style={{ display: 'block' }}>
              <div className="k">
                <span className="stat-icon" style={unreadChatCount > 0 ? { background: 'var(--danger-soft)', color: 'var(--danger)' } : { background: 'var(--accent-soft)', color: 'var(--accent-dark)' }}>
                  <Icon name="chat" size={18} />
                </span>
                Tư vấn trực tuyến
              </div>
              <div className="v" style={unreadChatCount > 0 ? { color: 'var(--danger)' } : undefined}>
                {unreadChatCount > 0 ? `${unreadChatCount} tin mới` : `${convs?.length ?? 0} hội thoại`}
              </div>
              <div className="d">{unreadChatCount > 0 ? 'Khách đang chờ phản hồi →' : 'Mở bảng điều khiển chat →'}</div>
            </Link>
          </div>

          {/* ---- Việc cần làm (To-do Actions) ---- */}
          <div>
            <div className="row-between mb-8">
              <h3 className="mb-0" style={{ fontSize: 16 }}>Việc cần xử lý ngay</h3>
              <span className="xs muted">Nhấp vào thẻ để chuyển tới danh sách xử lý</span>
            </div>
            <div className="grid-3">
              {[
                ['receipt', 'Đơn chờ xác nhận', s.todo.pending, '/admin/orders?status=PENDING', 'Xác nhận để chuẩn bị hàng', 'warning'],
                ['bank', 'Chờ đối soát chuyển khoản', s.todo.waitingPay, '/admin/orders?paymentStatus=WAITING', 'Khách đã báo chuyển khoản', 'warning'],
                ['box', 'Chờ giao cho vận chuyển', s.todo.toShip, '/admin/orders?status=CONFIRMED', 'Đã xác nhận, cần nhập mã vận đơn', 'info'],
                ['undo', 'Yêu cầu trả hàng mới', s.todo.returnRequested, '/admin/returns?status=REQUESTED', 'Cần duyệt hoặc từ chối', 'danger'],
                ['truck', 'Hàng trả đang về', s.todo.returnInTransit, '/admin/returns?status=IN_TRANSIT', 'Kiểm tra và nhận hàng vào kho', 'accent'],
                ['refresh', 'Chờ hoàn tiền', s.todo.refundPending, '/admin/orders?paymentStatus=REFUND_PENDING', 'Chuyển khoản hoàn cho khách', 'danger'],
              ].map(([icon, k, v, to, d, tone]) => (
                <Link key={k} to={to} className="card stat-card" style={{ display: 'block' }}>
                  <div className="k">
                    <span className="stat-icon" style={v ? { background: `var(--${tone}-soft)`, color: `var(--${tone === 'accent' ? 'accent-dark' : tone})` } : undefined}>
                      <Icon name={icon} size={18} />
                    </span>
                    {k}
                  </div>
                  <div className="v" style={!v ? { color: 'var(--text-soft)' } : undefined}>{v}</div>
                  <div className="d">{v ? d : 'Không có việc tồn đọng'} →</div>
                </Link>
              ))}
            </div>
          </div>

          <div className="split-2">
            {/* ---- Đơn mới nhất ---- */}
            <div className="card">
              <div className="card-header">
                <div>
                  <h3 className="mb-0">Đơn hàng mới nhất</h3>
                  <div className="xs muted">Các đơn đặt mua gần đây nhất</div>
                </div>
                <Link to="/admin/orders" className="small link">Tất cả đơn →</Link>
              </div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Mã đơn</th>
                      <th>Người nhận</th>
                      <th>Thời gian</th>
                      <th className="num">Tổng tiền</th>
                      <th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.recentOrders.map((o) => (
                      <tr key={o.orderId} className="clickable" onClick={() => navigate(`/admin/orders/${o.orderId}`)}>
                        <td className="mono bold">{o.orderId}</td>
                        <td>
                          <div className="small bold">{o.receiverName}</div>
                          <div className="xs muted">{o.itemCount} sản phẩm · {o.paymentMethod === 'COD' ? 'COD' : 'Chuyển khoản'}</div>
                        </td>
                        <td className="small muted nowrap">{fmtDateTime(o.createdAt)}</td>
                        <td className="num bold">{money(o.totalAmount)}</td>
                        <td>
                          <div className="stack-sm" style={{ alignItems: 'flex-start' }}>
                            <OrderStatusBadge s={o.orderStatus} />
                            <PaymentBadge s={o.paymentStatus} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="stack" style={{ gap: 16 }}>
              {/* ---- Doanh thu tóm tắt ---- */}
              <Link to="/admin/statistics?tab=revenue" className="card stat-card" style={{ display: 'block' }}>
                <div className="k"><span className="stat-icon"><Icon name="trend" size={18} /></span>Doanh thu tháng này (đã chốt sổ)</div>
                <div className="v">{money(s.month.revenue)}</div>
                <div className="d">{s.month.orders} đơn · tạm tính thêm {short(s.provisional)} đang trong hạn trả hàng</div>
                <div className="mt-16"><BarChart mini data={s.revenue.map((r) => ({ key: r.key, label: r.label, value: r.revenue, title: `${r.label}: ${money(r.revenue)} · ${r.orders} đơn` }))} /></div>
                <div className="d" style={{ marginTop: 8 }}>Xem thống kê doanh thu chi tiết →</div>
              </Link>

              {/* ---- Đơn theo trạng thái ---- */}
              <div className="card">
                <div className="card-header"><h3>Đơn theo trạng thái</h3><span className="muted small">{s.totalOrders} đơn</span></div>
                <div className="card-body stack" style={{ gap: 10 }}>
                  {Object.entries(ORDER_STATUS).map(([k, v]) => {
                    const n = s.byStatus[k] || 0;
                    return (
                      <Link key={k} to={`/admin/orders?status=${k}`} className="stack-sm">
                        <div className="row-between small"><span>{v.label}</span><b>{n}</b></div>
                        <div className="hbar"><div style={{ width: `${(n / Math.max(1, s.totalOrders)) * 100}%`, background: `var(--${v.tone === 'neutral' ? 'text-soft' : v.tone})` }} /></div>
                      </Link>
                    );
                  })}
                </div>
              </div>

              {/* ---- CSKH gần nhất ---- */}
              {recentChat && (
                <div className="card">
                  <div className="card-header">
                    <div className="row" style={{ gap: 6 }}>
                      <Icon name="chat" size={16} />
                      <h3 className="mb-0">Hội thoại CSKH gần nhất</h3>
                    </div>
                    <Link to="/admin/chat" className="small link">Mở chat ({convs?.length || 0}) →</Link>
                  </div>
                  <div className="card-body" style={{ padding: 14 }}>
                    <div className="row" style={{ gap: 12, alignItems: 'center' }}>
                      <span className="avatar accent" style={{ flexShrink: 0 }}>
                        {initials(recentChat.customer?.fullName || '?')}
                      </span>
                      <div className="flex-1" style={{ minWidth: 0 }}>
                        <div className="row-between">
                          <b className="small">{recentChat.customer?.fullName?.trim() || 'Khách hàng'}</b>
                          <span className="xs muted">{recentChat.last?.guiLuc?.slice(11, 16) || ''}</span>
                        </div>
                        <div className="xs muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 2 }}>
                          {recentChat.last?.nguoiGuiId === user?.userId ? 'Bạn: ' : ''}{recentChat.last?.noiDung || 'Đang mở hội thoại'}
                        </div>
                      </div>
                      {recentChat.unread > 0 && (
                        <span className="badge badge-danger">{recentChat.unread}</span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ---- Cảnh báo kho ---- */}
          <div className="card">
            <div className="card-header">
              <div>
                <h3>Cảnh báo tồn kho</h3>
                <div className="xs muted">{s.lowStockCount} biến thể – màu còn ≤ 5 sản phẩm (cần xem xét nhập thêm)</div>
              </div>
              <Link to="/admin/statistics?tab=stock" className="small link">Xem tất cả tồn kho →</Link>
            </div>
            <div className="grid-3" style={{ padding: 16, gap: 12 }}>
              {s.lowStock.map((l) => (
                <Link key={l.variantId + l.colorId} to={`/admin/inventory?product=${l.product.productId}`} className="prod-cell" style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 10 }}>
                  <div className="thumb"><ProductImage product={l.product} color={l.colorId} /></div>
                  <div className="flex-1 small">
                    <div className="bold">{l.product.brand} {l.product.productName}</div>
                    <div className="xs muted row" style={{ gap: 6 }}>
                      <span className="swatch sm" style={{ background: l.colorId }} />
                      {l.size} · {l.colorName}
                    </div>
                  </div>
                  <span className={`badge plain ${l.stock === 0 ? 'badge-danger' : 'badge-warning'}`}>
                    {l.stock === 0 ? 'Hết hàng' : `Còn ${l.stock}`}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
