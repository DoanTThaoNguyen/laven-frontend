import { useState } from 'react';
import { Link, buildQuery } from '../../router.jsx';
import { Empty, ErrorBox, OrderStatusBadge, PaymentBadge, ProductImage, ReasonModal, ReturnBadge, Spinner, useAsync } from '../../components/ui.jsx';
import { cancelOrder, getMyOrder, getMyOrders } from '../../services/orderService.js';
import { fmtDate, money, ORDER_STATUS, PAYMENT_METHOD } from '../../utils/format.js';
import AccountShell from './AccountShell.jsx';

const orderList = '/account/orders';
const orderFilters = [['', 'Tất cả'], ...Object.entries(ORDER_STATUS).map(([value, { label }]) => [value, label])];

function statusFromQuery(query) {
  return Object.hasOwn(ORDER_STATUS, query?.status) ? query.status : '';
}

function OrderCard({ order, status, page }) {
  const items = order.details ?? [];
  const firstItem = items[0];
  return (
    <article className="card order-card">
      <header className="order-card-header">
        <div><h2>Đơn {order.orderId}</h2><span className="muted small">{fmtDate(order.createdAt)}</span></div>
        <OrderStatusBadge s={order.orderStatus} />
      </header>
      {firstItem?.product && <div className="order-card-product">
        <div className="thumb"><ProductImage product={firstItem.product} color={firstItem.colorId} /></div>
        <div>
          <strong>{firstItem.product.displayName || firstItem.product.productDisplayName || firstItem.product.productName}</strong>
          <div className="muted small">{[firstItem.variant?.size, firstItem.color?.name].filter(Boolean).join(' · ')}</div>
          {items.length > 1 && <div className="muted small">+ {items.length - 1} mặt hàng khác</div>}
        </div>
        <span className="muted small">× {firstItem.quantity}</span>
      </div>}
      <footer className="order-card-footer">
        {(order.itemCount != null || items.length > 0) && <span className="muted small">{order.itemCount ?? items.reduce((total, item) => total + item.quantity, 0)} sản phẩm</span>}
        <div className="order-card-actions">
          <div><span className="muted small">Tổng tiền </span><strong>{money(order.totalAmount)}</strong></div>
          <Link className="btn btn-outline" to={`${orderList}/${order.orderId}` + buildQuery({ status, page: page || undefined })}>Xem đơn hàng</Link>
        </div>
      </footer>
    </article>
  );
}

export function OrdersPage({ query }) {
  const status = statusFromQuery(query);
  const requestedPage = Number(query?.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 0;
  const orders = useAsync(() => getMyOrders({ status, page }), [status, page]);
  const visibleOrders = orders.data?.content;
  const pageLink = (next) => orderList + buildQuery({ status, page: next || undefined });
  return (
    <AccountShell>
      <h1 className="page-title mb-16">Đơn hàng của tôi</h1>
      <nav className="order-status-nav" aria-label="Lọc theo trạng thái đơn hàng">
        {orderFilters.map(([value, label]) => (
          <Link key={value} to={orderList + buildQuery({ status: value })}
            aria-current={value === status ? 'page' : undefined}>{label}</Link>
        ))}
      </nav>
      {orders.loading ? <Spinner /> : orders.error ? <ErrorBox error={orders.error} /> : (
        <>
          <p className="muted small order-result-count" role="status">{orders.data?.totalElements ?? 0} đơn hàng</p>
          {visibleOrders?.length ? <div className="stack">
            {visibleOrders.map((order) => <OrderCard key={order.orderId} order={order} status={status} page={page} />)}
          </div> : <div className="card">
            {status ? <Empty icon="bag" title="Không có đơn ở trạng thái này">
              <Link className="btn btn-outline" to={orderList}>Xem tất cả đơn hàng</Link>
            </Empty> : <Empty icon="bag" title="Bạn chưa có đơn hàng">
              <Link className="btn btn-primary" to="/products">Khám phá sản phẩm</Link>
            </Empty>}
          </div>}
          {orders.data?.totalPages > 1 && (
            <nav className="pager" aria-label="Trang đơn hàng">
              {page > 0 && <Link className="btn btn-outline btn-sm" to={pageLink(page - 1)}>Trang trước</Link>}
              <span>Trang {page + 1} / {orders.data.totalPages}</span>
              {page + 1 < orders.data.totalPages && <Link className="btn btn-outline btn-sm" to={pageLink(page + 1)}>Trang sau</Link>}
            </nav>
          )}
        </>
      )}
    </AccountShell>
  );
}

function OrderDetailItem({ item }) {
  const { product, variant, color, quantity, subtotal } = item;
  const name = product?.displayName || product?.productName || 'Sản phẩm';
  const options = [variant?.size, color?.name].filter(Boolean).join(' · ');
  const preview = (
    <>
      <span className="thumb order-item-thumb" aria-hidden="true"><ProductImage product={product} color={item.colorId} /></span>
      <span className="order-item-copy">
        <strong>{name}</strong>
        <small className="muted">{options ? `${options} · ` : ''}SL: {quantity}</small>
      </span>
    </>
  );

  return (
    <li className="order-detail-item">
      {product?.productId ? (
        <Link className="order-item-preview" to={`/products/${encodeURIComponent(product.productId)}`}>{preview}</Link>
      ) : <div className="order-item-preview">{preview}</div>}
      <strong className="order-item-price">{money(subtotal)}</strong>
    </li>
  );
}

export function OrderDetailPage({ params, query }) {
  const result = useAsync(() => getMyOrder(params.id), [params.id]);
  const [cancelling, setCancelling] = useState(false);
  const order = result.data;
  return (
    <AccountShell>
      <Link className="store-link" to={orderList + buildQuery({ status: statusFromQuery(query), page: query?.page })}>‹ Đơn hàng của tôi</Link>
      <h1 className="page-title mb-16">Đơn {params.id}</h1>
      {result.loading ? <Spinner /> : result.error ? <ErrorBox error={result.error} /> : order && (
        <div className="stack">
          <div className="row wrap">
            <OrderStatusBadge s={order.orderStatus} />
            <PaymentBadge s={order.paymentStatus} />
            {order.returnRecord && <ReturnBadge s={order.returnRecord.status} />}
          </div>
          <section className="card">
            <div className="card-header"><h2>Sản phẩm</h2></div>
            <div className="card-body">
              {order.details?.length > 0 && <ul className="order-detail-items">
                {order.details.map((item) => <OrderDetailItem key={item.key} item={item} />)}
              </ul>}
              <div className="summary-row"><span>Phí vận chuyển</span><span>{money(order.shippingFee)}</span></div>
              {order.discountAmount > 0 && <div className="summary-row"><span>Đã giảm</span><span>{money(order.discountAmount)}</span></div>}
              <div className="summary-row total"><span>Tổng thanh toán</span><span className="v">{money(order.totalAmount)}</span></div>
            </div>
          </section>
          <section className="card card-body">
            <h2>Giao hàng và thanh toán</h2>
            <p>{order.receiverName} · {order.receiverPhone}</p>
            <p>{[order.receiverAddressLine, order.receiverWard, order.receiverCity].filter(Boolean).join(', ')}</p>
            <p>{PAYMENT_METHOD[order.paymentMethod]}</p>
            {order.trackingCode && <p>Mã vận đơn <strong>{order.trackingCode}</strong></p>}
            {order.cancellation && <p>Lý do hủy đơn · {order.cancellation.reason}</p>}
            <div className="row wrap">
              {order.orderStatus === 'PENDING' && order.paymentMethod === 'BANK_TRANSFER' && ['PENDING', 'FAILED', 'WAITING'].includes(order.paymentStatus) && (
                <Link className="btn btn-primary" to={`/payment/${order.orderId}`}>Xem thanh toán VietQR</Link>
              )}
              {order.orderStatus === 'PENDING' && order.paymentStatus !== 'WAITING' && (
                <button className="btn btn-outline" onClick={() => setCancelling(true)}>Hủy đơn hàng</button>
              )}
              {order.orderStatus === 'COMPLETED' && !order.returnRecord && (
                <Link className="btn btn-outline" to={`/account/orders/${order.orderId}/return`}>Yêu cầu trả hàng</Link>
              )}
            </div>
          </section>
          {cancelling && <ReasonModal title="Hủy đơn hàng" danger confirmText="Xác nhận hủy" onClose={() => setCancelling(false)}
            onSubmit={async (reason) => { await cancelOrder(order.orderId, reason); await result.reload(); }} />}
        </div>
      )}
    </AccountShell>
  );
}
