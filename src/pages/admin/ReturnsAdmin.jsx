import { useState } from 'react';
import { Link, buildQuery, navigate } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { ConfirmModal, ErrorBox, Modal, OrderStatusBadge, PaymentBadge, ReasonModal, ReturnBadge, Spinner, useAsync } from '../../components/ui.jsx';
import { OrderItemList, OrderTimeline, OrderTotals, ReturnSummary } from '../../components/OrderParts.jsx';
import { getOrder } from '../../services/orderAdminService.js';
import { approveReturn, getReturn, listReturns, listStockChoices, markInTransit, receiveReturn, rejectReturn } from '../../services/returnAdminService.js';
import { fmtDateTime, money, PAYMENT_METHOD, RETURN_REASON, RETURN_STATUS, RETURN_TYPE, toDate } from '../../utils/format.js';
import { FilterActions, RangeField, RecordsTable, RecordLink, StatusSelect } from './RecordsTable.jsx';

export function AdminReturnsPage({ query }) {
  const key = JSON.stringify(query);
  const result = useAsync(() => listReturns({ ...query, page: Number(query.page) || 0 }), [key]);
  return <AdminLayout title="Trả hàng và giao thất bại">
    {/* 4 cột × 2 hàng: 7 ô lọc + ô nút */}
    <form key={key} className="card toolbar mb-16 admin-record-filters" style={{ '--filter-cols': 4 }} onSubmit={(event) => {
      event.preventDefault();
      navigate('/admin/returns' + buildQuery(Object.fromEntries(new FormData(event.currentTarget))));
    }}>
      <label className="field"><span className="label">Mã đơn</span><input className="input" name="orderId" defaultValue={query.orderId} placeholder="ORD…" /></label>
      <label className="field"><span className="label">Khách / người nhận</span><input className="input" name="customerName" defaultValue={query.customerName} /></label>
      <StatusSelect label="Trạng thái" name="status" value={query.status} values={RETURN_STATUS} />
      <StatusSelect label="Loại phiếu" name="type" value={query.type} values={RETURN_TYPE} />
      <StatusSelect label="Lý do" name="reason" value={query.reason} values={RETURN_REASON} />
      <RangeField label="Ngày tạo" type="date" query={query} fromName="from" toName="to" />
      <RangeField label="Số tiền hoàn (đ)" query={query} fromName="minRefund" toName="maxRefund" />
      <FilterActions resetTo="/admin/returns" />
    </form>
    <RecordsTable result={result} basePath="/admin/returns" query={query}
      headings={['Mã đơn', 'Người nhận', 'Loại phiếu', 'Lý do', 'Ngày tạo', 'Số tiền hoàn', 'Trạng thái']}
      render={(record) => <tr key={record.orderId}>
        <td><RecordLink to={`/admin/returns/${record.orderId}`}>{record.orderId}</RecordLink></td>
        <td>{record.receiverName}</td><td>{RETURN_TYPE[record.returnType]}</td>
        <td>{RETURN_REASON[record.returnReason] || '—'}</td><td>{fmtDateTime(record.createdAt)}</td>
        <td>{money(record.refundAmount)}</td><td><ReturnBadge s={record.status} /></td>
      </tr>} />
  </AdminLayout>;
}

const itemName = (item) => [item.productDisplayName, item.size, item.colorName].filter(Boolean).join(' · ');

/** Nhận và kiểm tra hàng về (giao thất bại hoặc khách trả). Shop gửi nhầm thì chọn món thực nhận */
function ReceiveForm({ record, onReceived }) {
  const wrongItem = record.returnReason === 'WRONG_ITEM';
  const choices = useAsync(() => (wrongItem ? listStockChoices() : Promise.resolve([])), [wrongItem]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const items = record.items.map(({ variantId, colorId }, index) => {
      const [receivedVariantId, receivedColorId] = String(form.get('received-' + index) || '').split('|');
      return {
        variantId, colorId,
        damagedQuantity: Number(form.get('damaged-' + index)),
        inspectionNote: String(form.get('note-' + index)).trim() || null,
        receivedVariantId: receivedVariantId || null, receivedColorId: receivedColorId || null,
      };
    });
    if (items.some((item) => item.damagedQuantity > 0 && !item.inspectionNote)) {
      setError('Ghi chú kiểm tra cho từng sản phẩm có hư hỏng.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await receiveReturn(record.orderId, items);
      await onReceived();
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  }
  return <form className="card card-body stack" onSubmit={submit}>
    <h2>Kiểm tra hàng nhận về</h2>
    <p className="muted small mb-0">Hàng còn tốt được cộng lại vào kho. Số lượng hư hỏng phải có ghi chú.</p>
    {record.items.map((item, index) => <fieldset className="return-inspection" key={`${item.variantId}|${item.colorId}`}>
      <legend>{itemName(item)} × {item.quantity}</legend>
      {wrongItem && <label className="field"><span className="label">Sản phẩm thực nhận</span>
        <select name={'received-' + index} className="select" required>
          <option value="">{choices.loading ? 'Đang tải sản phẩm…' : 'Chọn sản phẩm, kích thước và màu'}</option>
          {choices.data?.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>}
      <label className="field"><span className="label">Số lượng hư hỏng</span><input className="input" name={'damaged-' + index} required type="number" min="0" max={item.quantity} defaultValue={0} /></label>
      <label className="field"><span className="label">Ghi chú kiểm tra</span><textarea className="textarea" name={'note-' + index} maxLength={500} /></label>
    </fieldset>)}
    <ErrorBox error={error || choices.error} />
    <button className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Xác nhận nhận hàng'}</button>
  </form>;
}

/** Xem nhanh đơn gốc của phiếu trả mà không rời trang phiếu */
function OrderModal({ orderId, onClose }) {
  const result = useAsync(() => getOrder(orderId), [orderId]);
  const order = result.data;
  return <Modal title={`Đơn hàng ${orderId}`} onClose={onClose} footer={<>
    <button type="button" className="btn btn-outline" onClick={onClose}>Đóng</button>
    <Link className="btn btn-primary" to={`/admin/orders/${orderId}`}>Mở trang đơn hàng</Link>
  </>}>
    {result.loading ? <Spinner /> : result.error ? <ErrorBox error={result.error} /> : order && <div className="stack">
      <div className="row wrap"><OrderStatusBadge s={order.orderStatus} /><PaymentBadge s={order.paymentStatus} /></div>
      <OrderTimeline order={order} />
      <p className="mb-0">{order.receiverName} · {order.receiverPhone}</p>
      <p className="mb-0">{[order.receiverAddressLine, order.receiverWard, order.receiverCity].filter(Boolean).join(', ')}</p>
      <p className="mb-0">Đặt lúc {fmtDateTime(order.createdAt)} · {PAYMENT_METHOD[order.paymentMethod]}{order.trackingCode ? ` · Mã vận đơn ${order.trackingCode}` : ''}</p>
      <OrderItemList items={order.details} />
      <div><OrderTotals order={order} /></div>
    </div>}
  </Modal>;
}

const isVideo = (url) => /\/video\/|\.(mp4|mov)(\?|$)/i.test(url);

// key theo mã đơn: chuyển sang phiếu khác thì modal / form của phiếu trước được làm mới
export function AdminReturnDetailPage({ params }) {
  return <ReturnDetail key={params.orderId} params={params} />;
}

function ReturnDetail({ params }) {
  const result = useAsync(() => getReturn(params.orderId), [params.orderId]);
  const [action, setAction] = useState(null);
  const record = result.data;
  const update = async (run) => {
    await run();
    await result.reload();
  };
  const canSendBack = record?.status === 'APPROVED' && record.returnReason !== 'NOT_RECEIVED'
    && (!record.sendBackDeadline || toDate(record.sendBackDeadline) > new Date());
  return <AdminLayout title={`Phiếu trả hàng ${params.orderId}`} actions={<Link to="/admin/returns" className="btn btn-outline">Về danh sách</Link>}>
    {result.loading ? <Spinner /> : result.error ? <ErrorBox error={result.error} /> : record && <div className="stack">
      <section className="card card-body stack">
        <div className="row-between wrap">
          <h2 className="mb-0">{RETURN_TYPE[record.returnType]}</h2>
          <div className="row wrap"><ReturnBadge s={record.status} /><PaymentBadge s={record.paymentStatus} /></div>
        </div>
        <div className="row wrap">
          <span>Đơn <button type="button" className="link bold" style={{ background: 'none', border: 0, padding: 0, fontSize: 'inherit' }} onClick={() => setAction('order')}>{params.orderId}</button> · {record.receiverName} · Tổng đơn {money(record.totalAmount)}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setAction('order')}>Xem chi tiết đơn hàng</button>
        </div>
        <ReturnSummary record={record} />
        {record.returnType === 'FAILED_DELIVERY' && record.status === 'IN_TRANSIT' && <div className="alert alert-info">Hàng đang được trả về cửa hàng. Kiểm tra từng món khi nhận.</div>}
        {record.paymentStatus === 'REFUND_PENDING' && <div className="alert alert-warning">Đơn đang chờ hoàn {money(record.refundAmount)}. Xác nhận hoàn tiền ở trang đơn hàng.</div>}
        <div className="row wrap">
          {record.status === 'REQUESTED' && <>
            <button type="button" className="btn btn-primary" onClick={() => setAction('approve')}>Duyệt yêu cầu</button>
            <button type="button" className="btn btn-outline" onClick={() => setAction('reject')}>Từ chối</button>
          </>}
          {canSendBack && <button type="button" className="btn btn-primary" onClick={() => setAction('transit')}>Khách đã gửi hàng</button>}
        </div>
      </section>
      <section className="card">
        <div className="card-header"><h2>Sản phẩm trả</h2></div>
        <div className="table-wrap"><table className="table"><thead><tr><th>Sản phẩm</th><th>Số lượng</th><th>Đơn giá</th><th>Hư hỏng</th><th>Ghi chú kiểm tra</th></tr></thead>
          <tbody>{record.items.map((item) => <tr key={`${item.variantId}|${item.colorId}`}>
            <td>{itemName(item)}</td><td>{item.quantity}</td><td>{money(item.unitPrice)}</td>
            <td>{item.damagedQuantity ?? '—'}</td><td>{item.inspectionNote || '—'}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
      {record.evidenceUrls?.length > 0 && <section className="card card-body stack">
        <h2>Bằng chứng của khách</h2>
        <div className="row wrap">
          {record.evidenceUrls.map((url) => isVideo(url)
            ? <video key={url} src={url} controls width="320" />
            : <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt="Ảnh bằng chứng" width="160" /></a>)}
        </div>
      </section>}
      {record.status === 'IN_TRANSIT' && <ReceiveForm record={record} onReceived={result.reload} />}
    </div>}
    {action === 'order' && <OrderModal orderId={params.orderId} onClose={() => setAction(null)} />}
    {action === 'reject' && <ReasonModal title="Từ chối yêu cầu" label="Lý do từ chối" danger onClose={() => setAction(null)}
      onSubmit={(reason) => update(() => rejectReturn(params.orderId, reason))} />}
    {action === 'approve' && <ConfirmModal title="Duyệt yêu cầu" onClose={() => setAction(null)}
      message={record.returnReason === 'NOT_RECEIVED'
        ? 'Khách báo không nhận được hàng. Duyệt sẽ chuyển đơn sang Trả hàng và hoàn tiền nếu đã thanh toán.'
        : 'Sau khi duyệt, khách có 7 ngày để gửi hàng về cửa hàng.'}
      onConfirm={() => update(() => approveReturn(params.orderId))} />}
    {action === 'transit' && <ConfirmModal title="Khách đã gửi hàng" message="Chuyển phiếu sang trạng thái hàng đang về?"
      onClose={() => setAction(null)} onConfirm={() => update(() => markInTransit(params.orderId))} />}
  </AdminLayout>;
}
