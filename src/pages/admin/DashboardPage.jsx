// [TV1] DASHBOARD – màn hình tổng quan khi nhân viên vào trang quản trị:
// chỉ số hôm nay, việc cần xử lý, doanh thu, cảnh báo kho.
// (Số liệu phân tích chi tiết theo khoảng thời gian nằm ở trang Thống kê – StatisticsPage.jsx)
import { useState } from 'react';
import { Link } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, ErrorBox, OrderStatusBadge, PaymentBadge } from '../../components/ui.jsx';
import { BarChart, short } from '../../components/Charts.jsx';
import { getDashboard } from '../../services/dashboardService.js';
import { fmtDateTime, money } from '../../utils/format.js';
import DashboardSales from './DashboardSales.jsx';

export default function DashboardPage() {
  const [refreshKey, setRefreshKey] = useState(0);
  const reload = () => setRefreshKey((k) => k + 1);
  const { data: s, loading, error } = useAsync(() => getDashboard(), [refreshKey]);

  const revenueDelta = s?.today?.revenueDelta;
  const comparison = revenueDelta == null ? null : revenueDelta === 0
    ? 'Bằng hôm qua'
    : `${revenueDelta > 0 ? 'Cao hơn' : 'Thấp hơn'} hôm qua ${money(Math.abs(revenueDelta))}`;

  const pendingActions = [
    ['Đơn chờ xác nhận', s?.todo?.pending, '/admin/orders?status=PENDING', 'Xác nhận để chuẩn bị hàng', 'warning'],
    ['Chờ đối soát chuyển khoản', s?.todo?.waitingPay, '/admin/orders?paymentStatus=WAITING', 'Khách đã báo chuyển khoản', 'warning'],
    ['Chờ giao cho vận chuyển', s?.todo?.toShip, '/admin/orders?status=CONFIRMED', 'Đã xác nhận, cần nhập mã vận đơn', 'info'],
    ['Yêu cầu hoàn tiền', s?.todo?.returnRequested, '/admin/returns?status=REQUESTED', 'Cần duyệt hoặc từ chối', 'danger'],
    ['Hàng trả đang về', s?.todo?.returnInTransit, '/admin/returns?status=IN_TRANSIT', 'Kiểm tra và nhận hàng vào kho', 'info'],
    ['Chờ hoàn tiền', s?.todo?.refundPending, '/admin/orders?paymentStatus=REFUND_PENDING', 'Chuyển khoản hoàn cho khách', 'danger'],
  ].filter(([, count]) => count > 0);
  const soonOutOfStock = s?.outOfStockCount == null ? null : s.lowStockCount - s.outOfStockCount;
  const recentOrders = s?.recentOrders?.slice(0, 5) ?? [];

  return (
    <AdminLayout
      title="Dashboard"
      actions={
        <div className="row" style={{ gap: 8 }}>
          <button type="button" onClick={reload} disabled={loading} className="btn btn-outline btn-sm" title="Tải lại số liệu">
            <Icon name="refresh" size={15} /> Làm mới
          </button>
          <Link to="/admin/statistics" className="btn btn-outline btn-sm">
            <Icon name="chart" size={15} /> Xem thống kê chi tiết
          </Link>
        </div>
      }
    >
      <div className="dashboard-content">
        {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : (
          <>
          <section className="stack-sm" aria-labelledby="dashboard-revenue">
            <h2 id="dashboard-revenue" className="dashboard-section-title">Doanh thu</h2>
            <div className="dashboard-overview-grid">
              <div className="dashboard-daily">
                <div className="card stat-card">
                  <div className="k">
                    <span className="stat-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent-dark)' }}>
                      <Icon name="trend" size={18} />
                    </span>
                    Giá trị đơn đặt hôm nay
                  </div>
                  <div className="v">{money(s.today?.amount || 0)}</div>
                  <div className="d">Tổng giá trị đơn tạo hôm nay, trừ đơn đã hủy</div>
                  {comparison && <div className="d bold">{comparison}</div>}
                </div>

                <Link to="/admin/orders" className="card stat-card" style={{ display: 'block' }}>
                  <div className="k">
                    <span className="stat-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
                      <Icon name="receipt" size={18} />
                    </span>
                    Đơn hàng mới hôm nay
                  </div>
                  <div className="v">{s.today?.orders || 0}</div>
                  <div className="d">{s.today?.orders || 0} đơn phát sinh trong ngày, trừ đơn đã hủy</div>
                </Link>

              </div>
              <div className="card stat-card">
                <div className="k"><span className="stat-icon"><Icon name="trend" size={18} /></span>Doanh thu tháng này (đơn hàng đã chốt)</div>
                <div className="v">{money(s.month.revenue)}</div>
                <div className="d">{s.month.orders} đơn · tạm tính thêm {short(s.provisional)} đang trong hạn trả hàng</div>
                <div className="d" title="Doanh thu sau hoàn tiền trừ giá vốn sau khi thu hồi hàng, chi phí đóng gói và phí giao, phí trả hàng ghi trong hệ thống.">
                  Lãi từ đơn đã chốt (ước tính) · <strong>{s.month.estimatedProfit == null
                    ? (s.month.orders ? 'Thiếu dữ liệu chi phí' : 'Chưa có đơn đã chốt')
                    : money(s.month.estimatedProfit)}</strong>
                </div>
                <div className="mt-16"><BarChart mini data={s.revenue.map((r) => ({ key: r.key, label: r.label, value: r.revenue, title: `${r.label}: ${money(r.revenue)} · ${r.orders} đơn` }))} /></div>
                <Link to="/admin/statistics?tab=revenue" className="d">Xem thống kê doanh thu chi tiết →</Link>
              </div>
            </div>
          </section>

          <div className="dashboard-work-grid">
            <section className="card dashboard-work-card" aria-labelledby="dashboard-work">
              <div className="card-header"><h3 id="dashboard-work">Đơn hàng cần xử lý</h3></div>
              <div className="card-body stack-sm">
                {pendingActions.length === 0 && <p className="small muted">Hiện không có đơn hàng cần xử lý.</p>}
                {pendingActions.map(([label, count, to, description]) => (
                  <Link key={label} to={to} className="dashboard-action" data-tone={count >= 15 ? 'danger' : count >= 5 ? 'warning' : 'success'}>
                    <span className="row-between small"><strong>{label}</strong><b className="dashboard-action-count">{count}</b></span>
                    <small>{description}</small>
                  </Link>
                ))}
              </div>
            </section>
            <div className="dashboard-inventory-column">
            <Link to="/admin/products?status=low-stock" className="card stat-card" style={{ display: 'block' }}>
              <div className="k">
                <span className="stat-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent-dark)' }}>
                  <Icon name="layers" size={18} />
                </span>
                Cảnh báo tồn kho
              </div>
              <div className="v">{s.lowStockCount ?? '—'}</div>
              <div className="d">{soonOutOfStock == null ? 'Biến thể–màu còn tối đa 5 sản phẩm' : `${soonOutOfStock} biến thể–màu sắp hết · ${s.outOfStockCount} biến thể–màu hết hàng`}</div>
              <div className="d">Xem sản phẩm cần kiểm kho →</div>
            </Link>
          <section className="card dashboard-recent-orders" aria-labelledby="dashboard-recent-orders">
            <div className="card-header">
              <h3 id="dashboard-recent-orders">Đơn hàng gần đây</h3>
              <Link to="/admin/orders" aria-label="Xem tất cả đơn hàng" className="btn btn-outline btn-sm">Xem tất cả</Link>
            </div>
            {recentOrders.length ? (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr>
                    <th scope="col">Mã đơn</th>
                    <th scope="col" className="dashboard-order-date">Thời gian đặt</th>
                    <th scope="col" className="num">Tổng tiền</th>
                    <th scope="col">Trạng thái đơn</th>
                    <th scope="col">Thanh toán</th>
                  </tr></thead>
                  <tbody>{recentOrders.map((order) => (
                    <tr key={order.orderId}>
                      <td><Link className="dashboard-order-link" to={`/admin/orders/${encodeURIComponent(order.orderId)}`}>{order.orderId}</Link></td>
                      <td className="dashboard-order-date">{fmtDateTime(order.createdAt)}</td>
                      <td className="dashboard-order-total">{money(order.totalAmount)}</td>
                      <td><OrderStatusBadge s={order.orderStatus} /></td>
                      <td><PaymentBadge s={order.paymentStatus} /></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <div className="card-body muted">Chưa có đơn hàng.</div>}
          </section>
            </div>
          </div>
          </>
        )}
        <DashboardSales refreshKey={refreshKey} />
      </div>
    </AdminLayout>
  );
}
