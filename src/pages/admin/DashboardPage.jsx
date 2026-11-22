// [TV1] DASHBOARD – màn hình tổng quan khi nhân viên vào trang quản trị:
// việc cần xử lý, đơn mới nhất, đơn theo trạng thái, cảnh báo kho.
// (Số liệu phân tích chi tiết theo khoảng thời gian nằm ở trang Thống kê – StatisticsPage.jsx)
import { Link, navigate } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, ErrorBox, ProductImage, OrderStatusBadge, PaymentBadge } from '../../components/ui.jsx';
import { BarChart, short } from '../../components/Charts.jsx';
import { useAuth } from '../../store/hooks.js';
import { getDashboard } from '../../services/dashboardService.js';
import { money, fmtDateTime, ORDER_STATUS } from '../../utils/format.js';

function greeting() {
  const h = new Date().getHours();
  return h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
}

export default function DashboardPage() {
  const { data: s, loading, error } = useAsync(() => getDashboard(), []);
  const { user } = useAuth();

  return (
    <AdminLayout title="Dashboard" actions={<Link to="/admin/statistics" className="btn btn-outline btn-sm"><Icon name="chart" size={16} /> Xem thống kê chi tiết</Link>}>
      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : (
        <div className="stack" style={{ gap: 20 }}>
          <div className="row-between wrap">
            <div>
              <h1 className="page-title mb-0" style={{ fontSize: 24 }}>{greeting()}, {user?.fullName?.split(' ').slice(-1)[0]} 👋</h1>
              <div className="muted small mt-8">Hôm nay có <b>{s.today.orders}</b> đơn mới ({money(s.today.amount)}). Dưới đây là các việc đang chờ bạn xử lý.</div>
            </div>
          </div>

          {/* ---- Việc cần làm ---- */}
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
                <div className="k"><span className="stat-icon" style={v ? { background: `var(--${tone}-soft)`, color: `var(--${tone === 'accent' ? 'accent-dark' : tone})` } : undefined}><Icon name={icon} size={18} /></span>{k}</div>
                <div className="v" style={!v ? { color: 'var(--text-soft)' } : undefined}>{v}</div>
                <div className="d">{v ? d : 'Không có việc tồn đọng'} →</div>
              </Link>
            ))}
          </div>

          <div className="split-2">
            {/* ---- Đơn mới nhất ---- */}
            <div className="card">
              <div className="card-header"><h3>Đơn hàng mới nhất</h3><Link to="/admin/orders" className="small link">Tất cả đơn →</Link></div>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Mã đơn</th><th>Người nhận</th><th>Thời gian</th><th className="num">Tổng tiền</th><th>Trạng thái</th></tr></thead>
                  <tbody>
                    {s.recentOrders.map((o) => (
                      <tr key={o.orderId} className="clickable" onClick={() => navigate(`/admin/orders/${o.orderId}`)}>
                        <td className="mono">{o.orderId}</td>
                        <td><div className="small bold">{o.receiverName}</div><div className="xs muted">{o.itemCount} sản phẩm · {o.paymentMethod === 'COD' ? 'COD' : 'Chuyển khoản'}</div></td>
                        <td className="small muted nowrap">{fmtDateTime(o.createdAt)}</td>
                        <td className="num bold">{money(o.totalAmount)}</td>
                        <td><div className="stack-sm" style={{ alignItems: 'flex-start' }}><OrderStatusBadge s={o.orderStatus} /><PaymentBadge s={o.paymentStatus} /></div></td>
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
                <div className="d" style={{ marginTop: 8 }}>Xem thống kê doanh thu →</div>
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
            </div>
          </div>

          {/* ---- Cảnh báo kho ---- */}
          <div className="card">
            <div className="card-header">
              <div><h3>Cảnh báo tồn kho</h3><div className="xs muted">{s.lowStockCount} biến thể – màu còn ≤ 5 sản phẩm</div></div>
              <Link to="/admin/statistics?tab=inventory" className="small link">Xem tất cả →</Link>
            </div>
            <div className="grid-3" style={{ padding: 16, gap: 12 }}>
              {s.lowStock.map((l) => (
                <Link key={l.variantId + l.colorId} to={`/admin/inventory?product=${l.product.productId}`} className="prod-cell" style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 10 }}>
                  <div className="thumb"><ProductImage product={l.product} color={l.colorId} /></div>
                  <div className="flex-1 small"><div className="bold">{l.product.brand} {l.product.productName}</div><div className="xs muted row" style={{ gap: 6 }}><span className="swatch sm" style={{ background: l.colorId }} />{l.size} · {l.colorName}</div></div>
                  <span className={`badge plain ${l.stock === 0 ? 'badge-danger' : 'badge-warning'}`}>{l.stock === 0 ? 'Hết' : `Còn ${l.stock}`}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
