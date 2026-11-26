import { useState } from 'react';
import { Link, navigate } from '../../router.jsx';
import { Empty, ErrorBox, Spinner, useAsync } from '../../components/ui.jsx';
import { createReturn, getMyOrder } from '../../services/orderService.js';
import { fmtDate, RETURN_REASON } from '../../utils/format.js';
import { canRequestReturn, returnDeadline } from '../../utils/order.js';
import AccountShell from './AccountShell.jsx';

const MB = 1024 * 1024;

/** Kiểm tra file trước khi gửi để khách không phải chờ tải lên mới biết lỗi */
function fileError(video, images) {
  if (video?.size > 0) {
    if (!/\.(mp4|mov)$/i.test(video.name)) return 'Video chỉ chấp nhận định dạng MP4 hoặc MOV.';
    if (video.size >= 100 * MB) return 'Video phải nhỏ hơn 100 MB.';
  }
  if (images.some((file) => !/\.(jpe?g|png|webp)$/i.test(file.name))) return 'Ảnh chỉ chấp nhận JPG, PNG hoặc WEBP.';
  if (images.some((file) => file.size > 5 * MB)) return 'Mỗi ảnh không được vượt quá 5 MB.';
  return null;
}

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
    const quantities = needsEvidence ? Object.fromEntries(order.details.map(({ key }) => [key, Number(form.get(key))])) : {};
    const video = form.get('video');
    const images = form.getAll('images').filter((file) => file.size > 0);
    const invalid = needsEvidence && !Object.values(quantities).some(Boolean)
      ? 'Chọn số lượng cho ít nhất một sản phẩm cần trả.'
      : fileError(video, images);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await createReturn(order.orderId, {
        returnReason: reason, quantities, note: form.get('note'), video, images,
        refundBankName: form.get('refundBankName'), refundAccountNumber: form.get('refundAccountNumber'),
        refundAccountName: form.get('refundAccountName'),
      });
      navigate(`/account/orders/${order.orderId}`);
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  }

  return (
    <AccountShell>
      <Link className="store-link" to={`/account/orders/${params.id}`}>‹ Chi tiết đơn hàng</Link>
      <h1 className="page-title mb-16">Yêu cầu trả hàng</h1>
      {result.loading ? <Spinner /> : result.error ? <ErrorBox error={result.error} /> : !canRequestReturn(order) ? (
        <div className="card">
          <Empty icon="undo" title="Đơn hàng này không thể yêu cầu trả hàng">
            Chỉ đơn đã hoàn thành, trong vòng 7 ngày và chưa có yêu cầu trả hàng mới được gửi yêu cầu.
            <div className="mt-16"><Link className="btn btn-outline" to="/policy">Xem chính sách trả hàng</Link></div>
          </Empty>
        </div>
      ) : (
        <form className="card card-body stack" onSubmit={submit}>
          <p className="muted small mb-0">Hạn gửi yêu cầu: hết ngày {fmtDate(returnDeadline(order))}. Laven chỉ nhận trả hàng khi lỗi thuộc về cửa hàng và chịu phí vận chuyển chiều về.</p>
          <label className="field"><span className="label">Lý do trả hàng</span>
            <select className="select" value={reason} onChange={(event) => setReason(event.target.value)} required>
              <option value="">Chọn lý do</option>
              {Object.entries(RETURN_REASON).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          {reason === 'NOT_RECEIVED' && <div className="alert alert-info">Yêu cầu áp dụng cho toàn bộ đơn hàng, không cần mô tả và video.</div>}
          {needsEvidence && <>
            {order.details.map((item) => (
              <label className="field" key={item.key}>
                <span className="label">{item.product.displayName} · {[item.variant.size, item.color.name].filter(Boolean).join(' / ')} (đã mua {item.quantity})</span>
                <input className="input" name={item.key} type="number" min="0" max={item.quantity} defaultValue="0" required />
              </label>
            ))}
            <label className="field"><span className="label">Mô tả lỗi</span><textarea className="textarea" name="note" required maxLength={500} /></label>
            <label className="field"><span className="label">Video kiểm hàng (MP4 hoặc MOV, dưới 100 MB)</span>
              <input name="video" type="file" accept="video/mp4,video/quicktime,.mp4,.mov" required /></label>
            <label className="field"><span className="label">Ảnh bổ sung (tùy chọn, JPG/PNG/WEBP, tối đa 5 MB mỗi ảnh)</span>
              <input name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple /></label>
          </>}
          {order.paymentMethod === 'COD' && <>
            <label className="field"><span className="label">Ngân hàng nhận hoàn tiền</span><input className="input" name="refundBankName" required /></label>
            <label className="field"><span className="label">Số tài khoản</span>
              <input className="input" name="refundAccountNumber" required inputMode="numeric" pattern="\d{6,20}" title="Từ 6 đến 20 chữ số" /></label>
            <label className="field"><span className="label">Tên chủ tài khoản</span><input className="input" name="refundAccountName" required /></label>
          </>}
          <ErrorBox error={error} />
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi yêu cầu trả hàng'}</button>
        </form>
      )}
    </AccountShell>
  );
}
