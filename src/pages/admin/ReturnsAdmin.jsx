import { useState } from 'react';
import { Link, buildQuery, navigate } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { ConfirmModal, Empty, ErrorBox, ReasonModal, ReturnBadge, Spinner, useAsync } from '../../components/ui.jsx';
import { getOrder } from '../../services/orderAdminService.js';
import { listProductsAdmin } from '../../services/productAdminService.js';
import { approveReturn, listReturns, markInTransit, receiveReturn, rejectReturn } from '../../services/returnAdminService.js';
import { fmtDateTime, money, RETURN_REASON, RETURN_STATUS, RETURN_TYPE } from '../../utils/format.js';
import { RecordsTable, RecordLink, StatusSelect } from './RecordsTable.jsx';

export function AdminReturnsPage({ query }) {
  const key = JSON.stringify(query);
  const result = useAsync(() => listReturns(query), [key]);
  return <AdminLayout title="Trả hàng và giao thất bại">
    <form key={key} className="card toolbar mb-16 admin-record-filters" onSubmit={(event) => {
      event.preventDefault();
      navigate('/admin/returns' + buildQuery(Object.fromEntries(new FormData(event.currentTarget))));
    }}>
      <StatusSelect label="Trạng thái" name="status" value={query.status} values={RETURN_STATUS} />
      <StatusSelect label="Loại phiếu" name="type" value={query.type} values={RETURN_TYPE} />
      <button className="btn btn-primary">Lọc phiếu trả hàng</button>
    </form>
    <RecordsTable result={result} pageKey={key} headings={['Mã đơn', 'Người nhận', 'Loại phiếu', 'Ngày tạo', 'Số tiền hoàn', 'Trạng thái']}
      render={(record) => <tr key={record.orderId}>
        <td><RecordLink to={`/admin/returns/${record.orderId}`}>{record.orderId}</RecordLink></td>
        <td>{record.order?.receiverName}</td><td>{RETURN_TYPE[record.returnType]}</td><td>{fmtDateTime(record.createdAt)}</td>
        <td>{money(record.refundAmount)}</td><td><ReturnBadge s={record.status} /></td>
      </tr>} />
  </AdminLayout>;
}

function ReceiveForm({ record, onReceived }) {
  const wrongItem = record.returnReason === 'WRONG_ITEM';
  const catalog = useAsync(() => wrongItem ? listProductsAdmin() : Promise.resolve([]), [wrongItem]);
  const matches = (catalog.data ?? []).flatMap((product) => (product.variants ?? []).flatMap((variant) =>
    (variant.colors ?? []).map((color) => ({
      key: `${variant.variantId}|${color.colorId}`,
      label: [product.displayName || product.productName, variant.size, color.name].filter(Boolean).join(' · '),
    })),
  ));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const items = record.items.map(({ variantId, colorId }, index) => {
      const received = String(form.get('received-' + index) || '').split('|');
      return {
        variantId, colorId,
        damagedQuantity: Number(form.get('damaged-' + index)),
        inspectionNote: String(form.get('note-' + index) || '').trim(),
        receivedVariantId: received[0] || null, receivedColorId: received[1] || null,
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
    } finally {
      setBusy(false);
    }
  }
  return <form className="card card-body stack" onSubmit={submit}>
    <h2>Kiểm tra hàng nhận về</h2>
    {record.items.map((item, index) => <fieldset className="return-inspection" key={`${item.variantId}|${item.colorId}`}>
      <legend>{item.product?.displayName || item.product?.productName || 'Sản phẩm'} · {item.variant?.size} · {item.color?.name} × {item.quantity}</legend>
      {wrongItem && <label className="field"><span className="label">Sản phẩm thực nhận</span>
        <select name={'received-' + index} className="select" required>
          <option value="">{catalog.loading ? 'Đang tải sản phẩm…' : 'Chọn biến thể và màu'}</option>
          {matches.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>}
      <label className="field"><span className="label">Số lượng hư hỏng</span><input className="input" name={'damaged-' + index} required type="number" min="0" max={item.quantity} defaultValue={item.damagedQuantity || 0} /></label>
      <label className="field"><span className="label">Ghi chú kiểm tra</span><textarea className="textarea" name={'note-' + index} /></label>
    </fieldset>)}
    <ErrorBox error={error || catalog.error} />
    <button className="btn btn-primary" disabled={busy || (wrongItem && !matches.length)}>{busy ? 'Đang lưu…' : 'Xác nhận nhận hàng'}</button>
  </form>;
}

export function AdminReturnDetailPage({ params }) {
  const result = useAsync(() => getOrder(params.orderId), [params.orderId]);
  const [action, setAction] = useState(null);
  const record = result.data?.returnRecord;
  async function update(action) {
    await action();
    await result.reload();
  }
  return <AdminLayout title={`Phiếu trả hàng ${params.orderId}`} actions={<Link to="/admin/returns" className="btn btn-outline">Về danh sách</Link>}>
    {result.loading ? <Spinner /> : result.error ? <ErrorBox error={result.error} /> : !record ? (
      <div className="card"><Empty title="Đơn hàng chưa có phiếu trả" /></div>
    ) : <div className="stack">
      <section className="card card-body stack">
        <div className="row-between wrap"><h2 className="mb-0">{RETURN_TYPE[record.returnType]}</h2><ReturnBadge s={record.status} /></div>
        <div className="row wrap"><span>{RETURN_REASON[record.returnReason]}</span><RecordLink to={`/admin/orders/${params.orderId}`}>Xem đơn hàng</RecordLink></div>
        {record.note && <p>{record.note}</p>}
        {record.rejectionReason && <p>Lý do từ chối · {record.rejectionReason}</p>}
        <div className="summary-row"><span>Số tiền hoàn</span><strong>{money(record.refundAmount)}</strong></div>
        {record.evidences?.length > 0 && <ul>{record.evidences.map((file, index) => <li key={index}>
          {file.url && file.url !== '#' ? <a className="link" href={file.url}>{file.name}</a> : file.name}
        </li>)}</ul>}
        <div className="row wrap">
          {record.status === 'REQUESTED' && <>
            <button type="button" className="btn btn-primary" onClick={() => setAction('approve')}>Duyệt yêu cầu</button>
            <button type="button" className="btn btn-outline" onClick={() => setAction('reject')}>Từ chối</button>
          </>}
          {record.status === 'APPROVED' && record.returnReason !== 'NOT_RECEIVED' && (
            <button type="button" className="btn btn-primary" onClick={() => setAction('transit')}>Đánh dấu hàng đang về</button>
          )}
        </div>
      </section>
      {record.status === 'IN_TRANSIT' && <ReceiveForm record={record} onReceived={result.reload} />}
      {action === 'reject' && <ReasonModal title="Từ chối yêu cầu" danger onClose={() => setAction(null)}
        onSubmit={(reason) => update(() => rejectReturn(params.orderId, reason))} />}
      {['approve', 'transit'].includes(action) && <ConfirmModal title={action === 'approve' ? 'Duyệt yêu cầu' : 'Đánh dấu hàng đang về'}
        message={`Cập nhật phiếu trả hàng ${params.orderId}?`} onClose={() => setAction(null)}
        onConfirm={() => update(() => (action === 'approve' ? approveReturn : markInTransit)(params.orderId))} />}
    </div>}
  </AdminLayout>;
}
