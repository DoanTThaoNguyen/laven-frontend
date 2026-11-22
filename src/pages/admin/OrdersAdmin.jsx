import { useState } from 'react';
import { Link, buildQuery, navigate } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { ConfirmModal, ErrorBox, OrderStatusBadge, PaymentBadge, ReasonModal, Spinner, useAsync } from '../../components/ui.jsx';
import { cancelByStaff, getOrder, listOrders, updateOrderStatus, updatePayment } from '../../services/orderAdminService.js';
import { fmtDateTime, money, ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS } from '../../utils/format.js';
import { RecordsTable, RecordLink, StatusSelect } from './RecordsTable.jsx';

export function AdminOrdersPage({ query }) {
  const key = JSON.stringify(query);
  const result = useAsync(() => listOrders(query), [key]);
  function filter(event) {
    event.preventDefault();
    navigate('/admin/orders' + buildQuery({ customerId: query.customerId, ...Object.fromEntries(new FormData(event.currentTarget)) }));
  }
  return <AdminLayout title="Đơn hàng">
    <form key={key} className="card toolbar mb-16 admin-record-filters" onSubmit={filter}>
      <label className="field"><span className="label">Tìm đơn</span><input className="input" name="keyword" defaultValue={query.keyword} placeholder="Mã đơn, tên hoặc số điện thoại" /></label>
      <StatusSelect label="Trạng thái đơn" name="status" value={query.status} values={ORDER_STATUS} />
      <StatusSelect label="Thanh toán" name="paymentStatus" value={query.paymentStatus} values={PAYMENT_STATUS} />
      <StatusSelect label="Phương thức" name="paymentMethod" value={query.paymentMethod} values={PAYMENT_METHOD} />
      <button className="btn btn-primary">Lọc đơn hàng</button>
    </form>
    <RecordsTable result={result} pageKey={key} headings={['Mã đơn', 'Người nhận', 'Ngày đặt', 'Tổng tiền', 'Trạng thái', 'Thanh toán']}
      render={(order) => <tr key={order.orderId}>
        <td><RecordLink to={`/admin/orders/${order.orderId}`}>{order.orderId}</RecordLink></td>
        <td>{order.receiverName}</td><td>{fmtDateTime(order.createdAt)}</td><td>{money(order.totalAmount)}</td>
        <td><OrderStatusBadge s={order.orderStatus} /></td><td><PaymentBadge s={order.paymentStatus} /></td>
      </tr>} />
  </AdminLayout>;
}

export function AdminOrderDetailPage({ params }) {
  const result = useAsync(() => getOrder(params.id), [params.id]);
  const [action, setAction] = useState(null);
  const order = result.data;
  const actions = [];
  if (order) {
    const status = order.orderStatus;
    const payment = order.paymentStatus;
    const change = (label, value, textField) => actions.push({
      label, textField, submit: (valueText) => updateOrderStatus(order.orderId, value, textField ? { [textField.key]: valueText } : {}),
    });
    const reconcile = (label, value) => actions.push({ label, submit: () => updatePayment(order.orderId, value) });
    if (status === 'PENDING' && (order.paymentMethod === 'COD' || payment === 'PAID')) change('Xác nhận đơn', 'CONFIRMED');
    if (status === 'PENDING' && payment !== 'WAITING') {
      actions.push({ label: 'Hủy đơn', danger: true, textField: { label: 'Lý do hủy' }, submit: (reason) => cancelByStaff(order.orderId, reason) });
    }
    if (status === 'CONFIRMED') change('Bàn giao vận chuyển', 'SHIPPING', { key: 'trackingCode', label: 'Mã vận đơn' });
    if (status === 'SHIPPING') {
      change('Xác nhận đã giao', 'DELIVERED');
      change('Báo giao thất bại', 'DELIVERY_FAILED', { key: 'note', label: 'Lý do giao thất bại' });
    }
    if (status === 'DELIVERED' && payment === 'PAID') change('Hoàn thành đơn', 'COMPLETED');
    if (payment === 'WAITING' || (order.paymentMethod === 'COD' && payment === 'PENDING' && status === 'DELIVERED')) reconcile('Xác nhận đã thanh toán', 'PAID');
    if (payment === 'WAITING') reconcile('Báo thanh toán thất bại', 'FAILED');
    if (payment === 'REFUND_PENDING') reconcile('Xác nhận đã hoàn tiền', 'REFUNDED');
  }
  async function submit(value) {
    await action.submit(value);
    await result.reload();
  }
  return <AdminLayout title={`Đơn hàng ${params.id}`} actions={<Link to="/admin/orders" className="btn btn-outline">Về danh sách</Link>}>
    {result.loading ? <Spinner /> : result.error ? <ErrorBox error={result.error} /> : order && <div className="stack">
      <section className="card card-body stack">
        <div className="row wrap"><OrderStatusBadge s={order.orderStatus} /><PaymentBadge s={order.paymentStatus} /></div>
        <div className="row wrap">
          {actions.map((item) => <button key={item.label} className={`btn ${item.danger ? 'btn-danger' : 'btn-outline'}`} onClick={() => setAction(item)}>{item.label}</button>)}
          {order.returnRecord && <Link className="btn btn-outline" to={`/admin/returns/${order.orderId}`}>Xem phiếu trả hàng</Link>}
        </div>
      </section>
      <div className="grid-2">
        <section className="card card-body">
          <h2>Người nhận</h2><p>{order.receiverName} · {order.receiverPhone}</p>
          <p>{[order.receiverAddressLine, order.receiverWard, order.receiverCity].filter(Boolean).join(', ')}</p>
          {order.trackingCode && <p>Mã vận đơn · {order.trackingCode}</p>}
        </section>
        <section className="card card-body">
          <h2>Chi phí và thanh toán</h2><p>{PAYMENT_METHOD[order.paymentMethod]}</p>
          <div className="summary-row"><span>Tiền hàng</span><strong>{money(order.productTotal)}</strong></div>
          <div className="summary-row"><span>Vận chuyển</span><strong>{money(order.shippingFee)}</strong></div>
          <div className="summary-row"><span>Giảm giá</span><strong>{money(order.discountAmount)}</strong></div>
          <div className="summary-row total"><span>Tổng thanh toán</span><strong>{money(order.totalAmount)}</strong></div>
        </section>
      </div>
      <section className="card">
        <div className="card-header"><h2>Sản phẩm</h2></div>
        <div className="table-wrap"><table className="table"><thead><tr><th>Sản phẩm</th><th>Kích thước</th><th>Màu</th><th>Số lượng</th><th>Thành tiền</th></tr></thead>
          <tbody>{order.details?.map((item) => <tr key={item.key}><td>{item.product?.displayName}</td><td>{item.variant?.size}</td><td>{item.color?.name}</td><td>{item.quantity}</td><td>{money(item.subtotal)}</td></tr>)}</tbody>
        </table></div>
      </section>
    </div>}
    {action && (action.textField ? <ReasonModal title={action.label} label={action.textField.label} danger={action.danger} confirmText="Xác nhận"
      onClose={() => setAction(null)} onSubmit={submit} />
      : <ConfirmModal title={action.label} message={`Cập nhật đơn hàng ${params.id}?`} onClose={() => setAction(null)} onConfirm={submit} />)}
  </AdminLayout>;
}
