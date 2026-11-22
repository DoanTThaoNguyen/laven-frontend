import { useState } from 'react';
import { Link, navigate } from '../../router.jsx';
import { ErrorBox, Spinner, useAsync } from '../../components/ui.jsx';
import { createReturn, getMyOrder } from '../../services/orderService.js';
import { RETURN_REASON } from '../../utils/format.js';
import AccountShell from './AccountShell.jsx';

export default function ReturnRequestPage({ params }) {
  const result = useAsync(() => getMyOrder(params.id), [params.id]);
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const order = result.data;
  const needsEvidence = reason !== 'NOT_RECEIVED';

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const quantities = Object.fromEntries(order.details.map(({ key }) => [key, Number(form.get(key))]));
    if (needsEvidence && !Object.values(quantities).some(Boolean)) {
      setError('Chọn số lượng cho ít nhất một sản phẩm cần trả.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await createReturn(order.orderId, {
        returnReason: reason, quantities, note: form.get('note'), video: form.get('video'),
        images: form.getAll('images').filter((file) => file.size > 0),
        refundBankName: form.get('refundBankName'), refundAccountNumber: form.get('refundAccountNumber'),
        refundAccountName: form.get('refundAccountName'),
      });
      navigate(`/account/orders/${order.orderId}`);
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AccountShell>
      <Link className="store-link" to={`/account/orders/${params.id}`}>‹ Chi tiết đơn hàng</Link>
      <h1 className="page-title mb-16">Yêu cầu trả hàng</h1>
      {result.loading ? <Spinner /> : result.error ? <ErrorBox error={result.error} /> : order && (
        <form className="card card-body stack" onSubmit={submit}>
          <label className="field"><span className="label">Lý do trả hàng</span>
            <select className="select" value={reason} onChange={(event) => setReason(event.target.value)} required>
              <option value="">Chọn lý do</option>
              {Object.entries(RETURN_REASON).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          {needsEvidence && <>
            {order.details.map((item) => (
              <label className="field" key={item.key}>
                <span className="label">{item.product?.displayName || item.product?.productName || 'Sản phẩm'} · {[item.variant?.size, item.color?.name].filter(Boolean).join(' / ')}</span>
                <input className="input" name={item.key} type="number" min="0" max={item.quantity} defaultValue="0" required />
              </label>
            ))}
            <label className="field"><span className="label">Mô tả lỗi</span><textarea className="textarea" name="note" required /></label>
            <label className="field"><span className="label">Video kiểm hàng (dưới 100 MB)</span><input name="video" type="file" accept="video/*" required /></label>
            <label className="field"><span className="label">Ảnh bổ sung (tùy chọn)</span><input name="images" type="file" accept="image/*" multiple /></label>
          </>}
          {order.paymentMethod === 'COD' && [
            ['refundBankName', 'Ngân hàng nhận hoàn tiền'],
            ['refundAccountNumber', 'Số tài khoản'],
            ['refundAccountName', 'Tên chủ tài khoản'],
          ].map(([name, label]) => (
            <label className="field" key={name}><span className="label">{label}</span><input className="input" name={name} required /></label>
          ))}
          <ErrorBox error={error} />
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi yêu cầu trả hàng'}</button>
        </form>
      )}
    </AccountShell>
  );
}
