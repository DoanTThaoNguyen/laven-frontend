import { useEffect, useRef, useState } from 'react';
import { Link, buildQuery, navigate } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { ConfirmModal, ErrorBox, Modal, OrderStatusBadge, PaymentBadge, ReasonModal, Spinner, useAsync } from '../../components/ui.jsx';
import { CancellationInfo, OrderItemList, OrderTimeline, OrderTotals, ReturnSummary } from '../../components/OrderParts.jsx';
import { cancelByStaff, cancelManyByStaff, confirmManualPayment, getOrder, listOrders, listProductOptions, updateOrderStatus, updatePayment } from '../../services/orderAdminService.js';
import { fmtDateTime, money, ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS } from '../../utils/format.js';
import { canCancel, refundAmountOf, staffOrderActions } from '../../utils/order.js';
import { FilterActions, RangeField, RecordsTable, RecordLink, StatusSelect } from './RecordsTable.jsx';
import { useToast } from '../../store/hooks.js';

const PRODUCT_LIMIT = 50;
const productLabel = (product) => [product.brand, product.productName].filter(Boolean).join(' ');

/** Chọn nhiều sản phẩm: đơn có ít nhất một trong các sản phẩm đã chọn. Gửi lên form dưới dạng products=PRO1,PRO2 */
function ProductPicker({ value }) {
  const products = useAsync(listProductOptions, []);
  const [picked, setPicked] = useState(() => (value ? value.split(',') : []));
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!box.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const all = products.data || [];
  const shown = all.filter((product) => productLabel(product).toLowerCase().includes(keyword.trim().toLowerCase()));
  const toggle = (id) => setPicked((previous) => (previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]));
  const first = all.find((product) => product.productId === picked[0]);
  const summary = !picked.length ? 'Tất cả' : picked.length === 1 && first ? productLabel(first) : `${picked.length} sản phẩm`;

  return <div className="field"><span className="label" id="product-filter-label">Sản phẩm</span>
    <div className="dropdown filter-picker" ref={box} onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }}>
      <input type="hidden" name="products" value={picked.join(',')} />
      <button type="button" className="select" aria-labelledby="product-filter-label" aria-expanded={open} onClick={() => setOpen(!open)}
        style={{ textAlign: 'left', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{summary}</button>
      {open && <div className="dropdown-menu">
        <input className="input input-sm" placeholder="Tìm sản phẩm…" aria-label="Tìm sản phẩm" autoFocus value={keyword}
          onChange={(event) => setKeyword(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} />
        <div className="filter-picker-list">
          {products.loading && <Spinner />}
          {shown.map((product) => {
            const checked = picked.includes(product.productId);
            return <label key={product.productId} className="checkbox small">
              <input type="checkbox" checked={checked} disabled={!checked && picked.length >= PRODUCT_LIMIT} onChange={() => toggle(product.productId)} />
              {productLabel(product)}
            </label>;
          })}
          {products.data && !shown.length && <p className="muted small center">Không có sản phẩm phù hợp</p>}
        </div>
        <div className="row-between" style={{ borderTop: '1px solid var(--border)', paddingTop: 6 }}>
          <span className="xs muted">Đã chọn {picked.length}/{PRODUCT_LIMIT}</span>
          {picked.length > 0 && <button type="button" className="link small" style={{ width: 'auto', padding: '4px 8px' }} onClick={() => setPicked([])}>Bỏ chọn</button>}
        </div>
      </div>}
    </div>
  </div>;
}

/** Xem nhanh một đơn trước khi đưa vào danh sách hủy, không rời trang danh sách */
function ReviewModal({ orderId, selected, onToggle, onClose }) {
  const result = useAsync(() => getOrder(orderId), [orderId]);
  const order = result.data;
  return <Modal title={`Đơn hàng ${orderId}`} onClose={onClose} footer={<>
    <Link className="btn btn-outline" to={`/admin/orders/${orderId}`}>Mở trang chi tiết</Link>
    {order && canCancel(order) && <button className={`btn ${selected ? 'btn-outline' : 'btn-primary'}`} onClick={() => { onToggle(order); onClose(); }}>
      {selected ? 'Bỏ khỏi danh sách hủy' : 'Chọn để hủy'}
    </button>}
  </>}>
    {result.loading ? <Spinner /> : result.error ? <ErrorBox error={result.error} /> : order && <div className="stack">
      <div className="row wrap"><OrderStatusBadge s={order.orderStatus} /><PaymentBadge s={order.paymentStatus} /></div>
      <p className="mb-0">{order.receiverName} · {order.receiverPhone} · {fmtDateTime(order.createdAt)}</p>
      <OrderItemList items={order.details} />
      <div><OrderTotals order={order} /></div>
      {!canCancel(order) && <div className="alert alert-info">Chỉ hủy được đơn đang chờ xác nhận và không đang chờ đối soát chuyển khoản.</div>}
    </div>}
  </Modal>;
}

const BULK_REASONS = ['Sản phẩm lỗi từ nhà sản xuất', 'Sai lệch tồn kho, sản phẩm đã hết hàng', 'Sản phẩm tạm ngừng kinh doanh'];
const BULK_LIMIT = 100;

export function AdminOrdersPage({ query }) {
  const key = JSON.stringify(query);
  const result = useAsync(() => listOrders({ ...query, page: Number(query.page) || 0 }), [key]);
  // Đơn đã tick: giữ qua các trang và các lần lọc để gom đơn từ nhiều trang
  const [selected, setSelected] = useState({});
  const [reviewId, setReviewId] = useState(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [cancelled, setCancelled] = useState(null);
  const picked = Object.values(selected);
  const pageRows = (result.data?.content ?? []).filter(canCancel);
  const allOnPage = pageRows.length > 0 && pageRows.every((order) => selected[order.orderId]);

  const toggle = (order) => setSelected((previous) => {
    const next = { ...previous };
    if (next[order.orderId]) delete next[order.orderId];
    else next[order.orderId] = order;
    return next;
  });
  const togglePage = () => setSelected((previous) => {
    const next = { ...previous };
    pageRows.forEach((order) => { if (allOnPage) delete next[order.orderId]; else next[order.orderId] = order; });
    return next;
  });
  async function cancelSelected(reason) {
    const done = await cancelManyByStaff(picked.map((order) => order.orderId), reason);
    setSelected({});
    setCancelled(done);
    await result.reload();
  }
  function filter(event) {
    event.preventDefault();
    navigate('/admin/orders' + buildQuery(Object.fromEntries(new FormData(event.currentTarget))));
  }

  return <AdminLayout title="Đơn hàng">
    {/* 5 cột × 2 hàng: 9 ô lọc + ô nút */}
    <form key={key} className="card toolbar mb-16 admin-record-filters" style={{ '--filter-cols': 5 }} onSubmit={filter}>
      <label className="field"><span className="label">Mã đơn</span><input className="input" name="orderId" defaultValue={query.orderId} placeholder="ORD…" /></label>
      <label className="field"><span className="label">Tên khách hàng</span><input className="input" name="customerName" defaultValue={query.customerName} /></label>
      <ProductPicker value={query.products} />
      <StatusSelect label="Trạng thái đơn" name="status" value={query.status} values={ORDER_STATUS} />
      <StatusSelect label="Thanh toán" name="paymentStatus" value={query.paymentStatus} values={PAYMENT_STATUS} />
      <StatusSelect label="Phương thức" name="paymentMethod" value={query.paymentMethod} values={PAYMENT_METHOD} />
      <RangeField label="Ngày đặt" type="date" query={query} fromName="from" toName="to" />
      <RangeField label="Tổng tiền (đ)" query={query} fromName="minTotal" toName="maxTotal" />
      <label className="field"><span className="label">Sắp xếp theo ngày đặt</span>
        <select className="select" name="sort" defaultValue={query.sort || ''}>
          <option value="">Mới nhất trước</option>
          <option value="oldest">Cũ nhất trước</option>
        </select>
      </label>
      <FilterActions resetTo="/admin/orders" />
    </form>
    {picked.length > 0 && <div className="card card-body row-between wrap mb-16">
      <span><strong>Đã chọn {picked.length} đơn</strong> để hủy{picked.length > BULK_LIMIT ? ` · mỗi lần hủy tối đa ${BULK_LIMIT} đơn` : ''}</span>
      <div className="row wrap">
        <button className="btn btn-outline" onClick={() => setSelected({})}>Bỏ chọn tất cả</button>
        <button className="btn btn-danger" disabled={picked.length > BULK_LIMIT} onClick={() => setBulkOpen(true)}>Hủy {picked.length} đơn đã chọn</button>
      </div>
    </div>}
    <RecordsTable result={result} basePath="/admin/orders" query={query}
      headings={[
        <input key="all" type="checkbox" aria-label="Chọn mọi đơn hủy được trên trang" checked={allOnPage} disabled={!pageRows.length} onChange={togglePage} style={{ width: 18, height: 18, accentColor: 'var(--navy-800)' }} />,
        'Mã đơn', 'Khách hàng', 'Người nhận', 'Ngày đặt', 'Tổng tiền', 'Phương thức', 'Trạng thái', 'Thanh toán', '']}
      render={(order) => <tr key={order.orderId}>
        <td><input type="checkbox" aria-label={`Chọn đơn ${order.orderId}`} checked={!!selected[order.orderId]} disabled={!canCancel(order)}
          title={canCancel(order) ? undefined : 'Chỉ hủy được đơn đang chờ xác nhận'} onChange={() => toggle(order)} style={{ width: 18, height: 18, accentColor: 'var(--navy-800)' }} /></td>
        <td><RecordLink to={`/admin/orders/${order.orderId}`}>{order.orderId}</RecordLink></td>
        <td>{order.customerName}</td>
        <td>{order.receiverName}<div className="muted small">{order.receiverPhone}</div></td>
        <td>{fmtDateTime(order.createdAt)}</td><td>{money(order.totalAmount)}</td>
        <td>{order.paymentMethod === 'COD' ? 'COD' : 'Chuyển khoản'}</td>
        <td><OrderStatusBadge s={order.orderStatus} /></td><td><PaymentBadge s={order.paymentStatus} /></td>
        <td><button type="button" className="btn btn-outline btn-sm" onClick={() => setReviewId(order.orderId)}>Xem</button></td>
      </tr>} />
    {reviewId && <ReviewModal orderId={reviewId} selected={!!selected[reviewId]} onToggle={toggle} onClose={() => setReviewId(null)} />}
    {bulkOpen && <ReasonModal title={`Hủy ${picked.length} đơn hàng`} label="Lý do hủy (dùng chung cho các đơn)" danger confirmText={`Hủy ${picked.length} đơn`}
      suggestions={BULK_REASONS} onClose={() => setBulkOpen(false)} onSubmit={cancelSelected}>
      <p className="muted small">Mỗi đơn được cộng lại tồn kho và cấp một mã bồi thường cho khách. Nếu có đơn không còn hủy được, hệ thống báo lỗi và không hủy đơn nào.</p>
      <ul className="stack-sm mb-16">{picked.map((order) => <li key={order.orderId} className="row-between">
        <span><strong>{order.orderId}</strong> · {order.receiverName} · {money(order.totalAmount)}</span>
        <button type="button" className="btn btn-ghost btn-sm" disabled={picked.length === 1} onClick={() => toggle(order)}>Bỏ</button>
      </li>)}</ul>
    </ReasonModal>}
    {cancelled && <Modal title={`Đã hủy ${cancelled.length} đơn hàng`} onClose={() => setCancelled(null)}
      footer={<button className="btn btn-primary" onClick={() => setCancelled(null)}>Đóng</button>}>
      <div className="table-wrap"><table className="table"><thead><tr><th>Mã đơn</th><th>Mã bồi thường</th></tr></thead>
        <tbody>{cancelled.map((row) => <tr key={row.orderId}><td><RecordLink to={`/admin/orders/${row.orderId}`}>{row.orderId}</RecordLink></td><td><strong>{row.compensationCode}</strong></td></tr>)}</tbody>
      </table></div>
    </Modal>}
  </AdminLayout>;
}

/** Nhãn, câu hỏi xác nhận và API của từng thao tác (danh sách thao tác lấy từ staffOrderActions) */
const ACTIONS = {
  confirm: { label: 'Xác nhận đơn', run: (o) => updateOrderStatus(o.orderId, 'CONFIRMED') },
  ship: { label: 'Bàn giao vận chuyển', input: 'Mã vận đơn', run: (o, code) => updateOrderStatus(o.orderId, 'SHIPPING', code) },
  deliver: { label: 'Xác nhận đã giao', run: (o) => updateOrderStatus(o.orderId, 'DELIVERED') },
  deliveryFailed: {
    label: 'Báo giao thất bại', danger: true,
    message: () => 'Hệ thống tạo phiếu giao thất bại. Đơn đã thanh toán sẽ chuyển sang chờ hoàn tiền. Khách đạt 5 đơn giao thất bại sẽ bị khóa tài khoản.',
    run: (o) => updateOrderStatus(o.orderId, 'DELIVERY_FAILED'),
  },
  complete: { label: 'Hoàn thành đơn', run: (o) => updateOrderStatus(o.orderId, 'COMPLETED') },
  paid: { label: 'Xác nhận đã thanh toán', run: (o) => updatePayment(o.orderId, 'PAID') },
  failed: { label: 'Chưa nhận được tiền', danger: true, run: (o) => updatePayment(o.orderId, 'FAILED') },
  refund: {
    label: 'Xác nhận đã hoàn tiền',
    message: (o) => `Xác nhận đã chuyển khoản hoàn ${money(refundAmountOf(o))} cho khách?`,
    run: (o) => updatePayment(o.orderId, 'REFUNDED'),
  },
  // Hủy đơn có luồng riêng (StaffCancelModal) theo use case 2.4.2, không dùng ReasonModal chung
  cancel: { label: 'Hủy đơn hàng', danger: true },
  manualPayment: { label: 'Xác nhận chuyển khoản thủ công' },
};

const CANCEL_REASON_MAX = 500;

/**
 * [TV2] Use case 2.4.2 Hủy đơn hàng (Staff):
 * bước 2 kiểm tra thanh toán (luồng 2.1–2.2) → bước 3–6 nhập và kiểm tra lý do (luồng 6.1)
 * → bước 7–8 hộp thoại xác nhận (luồng 8.1–8.2) → gọi API → bước 16 thông báo thành công.
 */
function StaffCancelModal({ order, onClose, onDone }) {
  const toast = useToast();
  // Bước 2: đơn đang chờ xác nhận chuyển khoản thì báo luôn, không cho nhập lý do
  const [step, setStep] = useState(order.paymentStatus === 'WAITING' ? 'blocked' : 'reason');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // Bước 6: lý do không rỗng, tối đa 500 ký tự (câu báo lỗi giống backend)
  function checkReason() {
    const clean = reason.trim();
    if (!clean) return setReasonError('Lý do hủy đơn không được để trống');
    if (clean.length > CANCEL_REASON_MAX) return setReasonError('Lý do hủy đơn không được vượt quá 500 ký tự');
    setReasonError('');
    setStep('confirm');
  }

  // Bước 8: nhân viên chọn "Xác nhận" → backend hủy đơn, cấp mã bồi thường, cộng kho
  async function confirmCancel() {
    setBusy(true);
    setError(null);
    try {
      await cancelByStaff(order.orderId, reason.trim());
      toast.success('Hủy đơn hàng thành công');   // bước 16
      onClose();
      await onDone();
    } catch (failure) {
      setError(failure);   // ví dụ đơn vừa chuyển sang chờ xác nhận thanh toán ở máy khác
      setBusy(false);
    }
  }

  if (step === 'blocked') {
    // Luồng 2.1–2.2: hiện thông báo, nhân viên bấm "Xác nhận" là kết thúc
    return <Modal title="Hủy đơn hàng" onClose={onClose}
      footer={<button className="btn btn-primary" onClick={onClose}>Xác nhận</button>}>
      <div className="alert alert-warning">Đơn hàng đang chờ xác nhận thanh toán, không thể hủy</div>
    </Modal>;
  }

  if (step === 'confirm') {
    // Bước 7; luồng 8.1–8.2: "Quay lại" đóng hộp thoại, giữ nguyên đơn hàng
    return <Modal title="Xác nhận hủy đơn hàng" onClose={busy ? undefined : onClose} footer={<>
      <button className="btn btn-outline" disabled={busy} onClick={onClose}>Quay lại</button>
      <button className="btn btn-danger" disabled={busy} onClick={confirmCancel}>{busy ? 'Đang xử lý…' : 'Xác nhận'}</button>
    </>}>
      <p>Bạn có chắc chắn muốn hủy đơn hàng này không?</p>
      <p className="muted small mb-0">Đơn {order.orderId} · Lý do: {reason.trim()}</p>
      <ErrorBox error={error} />
    </Modal>;
  }

  // Bước 3–5: form nhập lý do
  return <Modal title="Hủy đơn hàng" onClose={onClose} footer={<>
    <button className="btn btn-outline" onClick={onClose}>Đóng</button>
    <button className="btn btn-danger" onClick={checkReason}>Xác nhận hủy đơn hàng</button>
  </>}>
    <p className="muted small">Hệ thống tự cấp mã bồi thường cho khách và cộng lại tồn kho.</p>
    <div className="field">
      <label className="label" htmlFor="staff-cancel-reason">Lý do hủy<span className="req">*</span></label>
      <textarea className="textarea" id="staff-cancel-reason" value={reason}
        onChange={(event) => { setReason(event.target.value); setReasonError(''); }} />
      <span className="xs muted">{reason.trim().length}/{CANCEL_REASON_MAX} ký tự</span>
      {reasonError && <span className="field-error">{reasonError}</span>}
    </div>
  </Modal>;
}

const nowInput = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

/** Quy trình 8.2: nhân viên nhập giao dịch trên sao kê khi webhook không tự xác nhận */
function ManualPaymentModal({ order, onClose, onDone }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(null);
    try {
      await confirmManualPayment(order.orderId, { ...form, amountIn: Number(form.amountIn), transactionDate: form.transactionDate + ':00' });
      await onDone();
      onClose();
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  }
  return <Modal title="Xác nhận chuyển khoản thủ công" onClose={onClose}>
    <form className="stack" onSubmit={submit}>
      <p className="muted small mb-0">Nhập đúng giao dịch trên sao kê ngân hàng. Số tiền phải bằng {money(order.totalAmount)} và nội dung phải chứa mã đơn.</p>
      <label className="field"><span className="label">Mã giao dịch trên sao kê</span><input className="input" name="bankReference" required maxLength={93} /></label>
      <label className="field"><span className="label">Số tài khoản nhận</span><input className="input" name="accountNumber" required /></label>
      <label className="field"><span className="label">Số tiền</span><input className="input" name="amountIn" type="number" min="1" required defaultValue={order.totalAmount} /></label>
      <label className="field"><span className="label">Nội dung chuyển khoản</span><input className="input" name="transferContent" required defaultValue={order.orderId} /></label>
      <label className="field"><span className="label">Thời gian giao dịch</span><input className="input" name="transactionDate" type="datetime-local" required defaultValue={nowInput()} /></label>
      <ErrorBox error={error} />
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-outline" onClick={onClose}>Đóng</button>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Đang xử lý…' : 'Xác nhận'}</button>
      </div>
    </form>
  </Modal>;
}

// key theo mã đơn: chuyển sang đơn khác thì modal đang mở của đơn trước được đóng lại
export function AdminOrderDetailPage({ params }) {
  return <OrderDetail key={params.id} params={params} />;
}

function OrderDetail({ params }) {
  const result = useAsync(() => getOrder(params.id), [params.id]);
  const [actionKey, setActionKey] = useState(null);
  const order = result.data;
  const action = ACTIONS[actionKey];
  const close = () => setActionKey(null);
  const submit = async (value) => {
    await action.run(order, value);
    await result.reload();
  };
  return <AdminLayout title={`Đơn hàng ${params.id}`} actions={<Link to="/admin/orders" className="btn btn-outline">Về danh sách</Link>}>
    {result.loading ? <Spinner /> : result.error ? <ErrorBox error={result.error} /> : order && <div className="stack">
      <section className="card card-body stack">
        <div className="row wrap"><OrderStatusBadge s={order.orderStatus} /><PaymentBadge s={order.paymentStatus} /></div>
        <OrderTimeline order={order} />
        <div className="row wrap">
          {staffOrderActions(order).map((key) => <button key={key} className={`btn ${ACTIONS[key].danger ? 'btn-danger' : 'btn-outline'}`} onClick={() => setActionKey(key)}>{ACTIONS[key].label}</button>)}
          {order.returnRecord && <Link className="btn btn-outline" to={`/admin/returns/${order.orderId}`}>Xem phiếu trả hàng</Link>}
        </div>
      </section>
      <div className="grid-2">
        <section className="card card-body">
          <h2>Khách hàng và người nhận</h2>
          {order.customer && <p><RecordLink to={`/admin/customers/${order.customer.userId}`}>{order.customer.fullName}</RecordLink> · {order.customer.email} · {order.customer.phone}</p>}
          <p>{order.receiverName} · {order.receiverPhone}</p>
          <p>{[order.receiverAddressLine, order.receiverWard, order.receiverCity].filter(Boolean).join(', ')}</p>
          {order.note && <p>Ghi chú · {order.note}</p>}
          {order.trackingCode && <p>Mã vận đơn · <strong>{order.trackingCode}</strong></p>}
          {order.confirmedAt && <p>Xác nhận bởi · {order.confirmedByName || 'Hệ thống (thanh toán tự động)'}</p>}
        </section>
        <section className="card card-body">
          <h2>Chi phí và thanh toán</h2>
          <p>{PAYMENT_METHOD[order.paymentMethod]}{order.paidAt ? ` · đã thanh toán ${fmtDateTime(order.paidAt)}` : ''}</p>
          <OrderTotals order={order} />
          {order.orderPromotion && <p className="small mb-0">Mã giảm đơn · {order.orderPromotion.promotionCode}</p>}
          {order.shippingPromotion && <p className="small mb-0">Mã giảm vận chuyển · {order.shippingPromotion.promotionCode}</p>}
          {order.paymentStatus === 'REFUND_PENDING' && <div className="alert alert-warning mt-16">Cần hoàn {money(refundAmountOf(order))} cho khách.</div>}
          {order.refundedAt && <p className="small mb-0">Đã hoàn tiền · {fmtDateTime(order.refundedAt)}</p>}
        </section>
      </div>
      {order.cancellation && <section className="card card-body"><h2>Thông tin hủy đơn</h2><CancellationInfo cancellation={order.cancellation} /></section>}
      {order.returnRecord && <section className="card card-body"><h2>Phiếu trả hàng / giao thất bại</h2><ReturnSummary record={order.returnRecord} /></section>}
      <section className="card">
        <div className="card-header"><h2>Sản phẩm</h2></div>
        <div className="table-wrap"><table className="table"><thead><tr><th>Sản phẩm</th><th>Kích thước</th><th>Màu</th><th>Số lượng</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead>
          <tbody>{order.details.map((item) => <tr key={item.key}><td>{item.product.displayName}</td><td>{item.variant.size}</td><td>{item.color.name}</td><td>{item.quantity}</td><td>{money(item.unitPrice)}</td><td>{money(item.subtotal)}</td></tr>)}</tbody>
        </table></div>
      </section>
    </div>}
    {actionKey === 'manualPayment' && <ManualPaymentModal order={order} onClose={close} onDone={result.reload} />}
    {actionKey === 'cancel' && <StaffCancelModal order={order} onClose={close} onDone={result.reload} />}
    {action?.input && <ReasonModal title={action.label} label={action.input} danger={action.danger} confirmText="Xác nhận" onClose={close} onSubmit={submit}>
      {action.note && <p className="muted small">{action.note}</p>}
    </ReasonModal>}
    {action?.run && !action.input && <ConfirmModal title={action.label} danger={action.danger}
      message={action.message ? action.message(order) : `Cập nhật đơn hàng ${params.id}?`} onClose={close} onConfirm={submit} />}
  </AdminLayout>;
}
