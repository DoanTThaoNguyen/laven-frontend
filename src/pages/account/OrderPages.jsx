import { useState } from 'react';
import { Link, buildQuery, navigate } from '../../router.jsx';
import { Empty, ErrorBox, OrderStatusBadge, PaymentBadge, ReasonModal, ReturnBadge, Spinner, useAsync } from '../../components/ui.jsx';
import { CancellationInfo, OrderItemList, OrderTimeline, OrderTotals, PageLinks, PaymentWaitingNotice, ReturnSummary } from '../../components/OrderParts.jsx';
import { cancelOrder, getMyOrder, getMyOrders } from '../../services/orderService.js';
import { fmtDate, fmtDateTime, money, ORDER_STATUS, PAYMENT_METHOD } from '../../utils/format.js';
import { canCancel, canRequestReturn, canViewPayment, returnDeadline } from '../../utils/order.js';
import AccountShell from './AccountShell.jsx';

const orderList = '/account/orders';
const orderFilters = [['', 'Tất cả'], ...Object.entries(ORDER_STATUS).map(([value, { label }]) => [value, label])];

const sortFromQuery = (query) => (query?.sort === 'oldest' ? 'oldest' : undefined);

function statusFromQuery(query) {
  return Object.hasOwn(ORDER_STATUS, query?.status) ? query.status : '';
}

function OrderCard({ order, status, sort, page }) {
  return (
    <article className="card order-card">
      <header className="order-card-header">
        <div><h2>Đơn {order.orderId}</h2><span className="muted small">{fmtDateTime(order.createdAt)}</span></div>
        <div className="row wrap"><OrderStatusBadge s={order.orderStatus} /><PaymentBadge s={order.paymentStatus} /></div>
      </header>
      <footer className="order-card-footer">
        <span className="muted small">{PAYMENT_METHOD[order.paymentMethod]} · Giao đến {order.receiverCity}</span>
        <div className="order-card-actions">
          <div><span className="muted small">Tổng tiền </span><strong>{money(order.totalAmount)}</strong></div>
          <Link className="btn btn-outline" to={`${orderList}/${order.orderId}` + buildQuery({ status, sort, page: page || undefined })}>Xem đơn hàng</Link>
        </div>
      </footer>
    </article>
  );
}

export function OrdersPage({ query }) {
  const status = statusFromQuery(query);
  const sort = sortFromQuery(query);
  const page = Math.max(0, Number(query?.page) || 0);
  const orders = useAsync(() => getMyOrders({ status, sort, page }), [status, sort, page]);
  return (
    <AccountShell>
      <h1 className="page-title mb-16">Đơn hàng của tôi</h1>
      <nav className="order-status-nav" aria-label="Lọc theo trạng thái đơn hàng">
        {orderFilters.map(([value, label]) => (
          <Link key={value} to={orderList + buildQuery({ status: value, sort })}
            aria-current={value === status ? 'page' : undefined}>{label}</Link>
        ))}
      </nav>
      {orders.loading ? <Spinner /> : orders.error ? <ErrorBox error={orders.error} /> : (
        <>
          <div className="row-between wrap order-result-count">
            <p className="muted small mb-0" role="status">{orders.data.totalElements} đơn hàng</p>
            <label className="row small">Sắp xếp
              <select className="select" style={{ width: 'auto' }} value={sort || ''}
                onChange={(event) => navigate(orderList + buildQuery({ status, sort: event.target.value || undefined }))}>
                <option value="">Mới nhất trước</option>
                <option value="oldest">Cũ nhất trước</option>
              </select>
            </label>
          </div>
          {orders.data.content.length ? <div className="stack">
            {orders.data.content.map((order) => <OrderCard key={order.orderId} order={order} status={status} sort={sort} page={page} />)}
          </div> : <div className="card">
            {status ? <Empty icon="bag" title="Không có đơn ở trạng thái này">
              <Link className="btn btn-outline" to={orderList}>Xem tất cả đơn hàng</Link>
            </Empty> : <Empty icon="bag" title="Bạn chưa có đơn hàng">
              <Link className="btn btn-primary" to="/products">Khám phá sản phẩm</Link>
            </Empty>}
          </div>}
          <PageLinks data={orders.data} link={(next) => orderList + buildQuery({ status, sort, page: next || undefined })} />
        </>
      )}
    </AccountShell>
  );
}

export function OrderDetailPage({ params, query }) {
  const result = useAsync(() => getMyOrder(params.id), [params.id]);
  const [cancelling, setCancelling] = useState(false);
  const order = result.data;
  return (
    <AccountShell>
      <Link className="store-link" to={orderList + buildQuery({ status: statusFromQuery(query), sort: sortFromQuery(query), page: query?.page })}>‹ Đơn hàng của tôi</Link>
      <h1 className="page-title mb-16">Đơn {params.id}</h1>
      {result.loading ? <Spinner /> : result.error ? <ErrorBox error={result.error} /> : order && (
        <div className="stack">
          <section className="card card-body stack">
            <div className="row wrap">
              <OrderStatusBadge s={order.orderStatus} />
              <PaymentBadge s={order.paymentStatus} />
              {order.returnRecord && <ReturnBadge s={order.returnRecord.status} />}
            </div>
            {order.paymentMethod === 'BANK_TRANSFER' && order.orderStatus === 'PENDING' && order.paymentStatus === 'WAITING' && <PaymentWaitingNotice />}
            <OrderTimeline order={order} />
          </section>
          <section className="card">
            <div className="card-header"><h2>Sản phẩm</h2></div>
            <div className="card-body">
              <OrderItemList items={order.details} />
              <OrderTotals order={order} />
            </div>
          </section>
          <section className="card card-body">
            <h2>Giao hàng và thanh toán</h2>
            <p>{order.receiverName} · {order.receiverPhone}</p>
            <p>{[order.receiverAddressLine, order.receiverWard, order.receiverCity].filter(Boolean).join(', ')}</p>
            {order.note && <p>Ghi chú · {order.note}</p>}
            <p>{PAYMENT_METHOD[order.paymentMethod]}</p>
            {order.trackingCode && <p>Mã vận đơn <strong>{order.trackingCode}</strong></p>}
            {order.refundedAt && <p>Đã hoàn tiền lúc {fmtDateTime(order.refundedAt)}</p>}
            {order.orderStatus === 'COMPLETED' && !order.returnRecord && (
              <p className="muted small">{canRequestReturn(order)
                ? `Bạn có thể yêu cầu trả hàng đến hết ngày ${fmtDate(returnDeadline(order))} nếu sản phẩm có lỗi của cửa hàng.`
                : 'Đơn hàng đã quá thời hạn yêu cầu trả hàng.'}</p>
            )}
            <div className="row wrap">
              {canViewPayment(order) && <Link className="btn btn-primary" to={`/payment/${order.orderId}`}>Xem thanh toán VietQR</Link>}
              {canCancel(order) && <button className="btn btn-outline" onClick={() => setCancelling(true)}>Hủy đơn hàng</button>}
              {canRequestReturn(order) && <Link className="btn btn-outline" to={`/account/orders/${order.orderId}/return`}>Yêu cầu trả hàng</Link>}
            </div>
          </section>
          {order.cancellation && <section className="card card-body"><h2>Thông tin hủy đơn</h2><CancellationInfo cancellation={order.cancellation} /></section>}
          {order.returnRecord && <section className="card card-body"><h2>Thông tin trả hàng</h2><ReturnSummary record={order.returnRecord} /></section>}
          {cancelling && <ReasonModal title="Hủy đơn hàng" label="Lý do hủy" danger confirmText="Xác nhận hủy" onClose={() => setCancelling(false)}
            suggestions={['Đổi ý, không muốn mua nữa', 'Muốn đổi sản phẩm khác', 'Đặt nhầm địa chỉ nhận hàng']}
            onSubmit={async (reason) => { await cancelOrder(order.orderId, reason); await result.reload(); }} />}
        </div>
      )}
    </AccountShell>
  );
}
