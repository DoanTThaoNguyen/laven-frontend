// [TV1] UC10 – Thanh toán chuyển khoản: xem VietQR, bấm "Tôi đã chuyển khoản" (PENDING/FAILED → WAITING).
// Trang tự kiểm tra trạng thái mỗi 3 giây (giống polling payment-status trong APINganHang).
import { useEffect, useState } from 'react';
import { navigate, Link } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, ErrorBox, MockQR, PaymentBadge, copyText } from '../../components/ui.jsx';
import { getMyOrder, getPaymentQr, notifyPayment } from '../../services/orderService.js';
import { useToast } from '../../store/hooks.js';
import { money } from '../../utils/format.js';

export default function PaymentPage({ params }) {
  const toast = useToast();
  const qr = useAsync(() => getPaymentQr(params.orderId), [params.orderId]);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let stop = false;
    const tick = () => getMyOrder(params.orderId).then((o) => !stop && setOrder(o)).catch(setError);
    tick();
    const t = setInterval(tick, 3000);
    return () => { stop = true; clearInterval(t); };
  }, [params.orderId]);

  if (error) return <div className="container page"><ErrorBox error={error} /></div>;
  if (!order || qr.loading) return <Spinner />;
  const ps = order.paymentStatus;

  async function notify() {
    setBusy(true);
    try { setOrder(await notifyPayment(order.orderId)); toast.success('Đã gửi thông báo. Nhân viên sẽ kiểm tra giao dịch.'); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="container page" style={{ maxWidth: 940 }}>
      <div className="steps">
        <span className="s on"><span className="n"><Icon name="check" size={14} /></span>Giỏ hàng</span><span className="line" />
        <span className="s on"><span className="n"><Icon name="check" size={14} /></span>Đặt hàng</span><span className="line" />
        <span className="s on"><span className="n">3</span>Thanh toán</span>
      </div>
      <div className="card">
        <div className="card-header">
          <div><h3>Thanh toán đơn {order.orderId}</h3><div className="small muted">Quét mã bằng ứng dụng ngân hàng bất kỳ</div></div>
          <PaymentBadge s={ps} />
        </div>
        <div className="card-body grid-2" style={{ gap: 32, alignItems: 'center' }}>
          <div className="center">
            <div className="qr-box"><MockQR text={order.orderId + order.totalAmount} /></div>
            <div className="xs muted mt-8">QR minh họa – backend sẽ trả ảnh VietQR thật</div>
          </div>
          <div className="stack">
            {[
              ['Ngân hàng', qr.data.bankId],
              ['Số tài khoản', qr.data.accountNo],
              ['Chủ tài khoản', qr.data.accountName],
              ['Số tiền', money(qr.data.amount), String(qr.data.amount)],
              ['Nội dung', qr.data.content, qr.data.content],
            ].map(([k, v, c]) => (
              <div key={k} className="row-between" style={{ padding: '10px 14px', background: '#faf8f5', borderRadius: 8, border: '1px solid var(--border)' }}>
                <span className="muted small">{k}</span>
                <span className="row" style={{ gap: 8 }}><b className={k === 'Số tiền' ? 'price-sale' : ''}>{v}</b>
                  {c && <button className="btn btn-ghost btn-sm" onClick={() => copyText(c, toast)}><Icon name="copy" size={14} /></button>}</span>
              </div>
            ))}
            <div className="alert alert-warning"><Icon name="alert" size={18} /> <span>Chuyển <b>đúng số tiền</b> và ghi <b>đúng nội dung</b> là mã đơn để cửa hàng đối soát nhanh.</span></div>

            {(ps === 'PENDING' || ps === 'FAILED') && (
              <>
                {ps === 'FAILED' && <div className="alert alert-danger"><Icon name="alert" size={18} /> Nhân viên chưa thấy tiền về. Vui lòng kiểm tra và chuyển lại, sau đó bấm nút bên dưới.</div>}
                <button className="btn btn-success btn-lg" disabled={busy} onClick={notify}><Icon name="check" size={18} /> Tôi đã chuyển khoản</button>
              </>
            )}
            {ps === 'WAITING' && <div className="alert alert-info"><Icon name="clock" size={18} /> Đã ghi nhận. Nhân viên đang kiểm tra giao dịch – trang tự cập nhật khi có kết quả.</div>}
            {ps === 'PAID' && <div className="alert alert-success"><Icon name="check" size={18} /> Thanh toán thành công! Đơn hàng sẽ được xác nhận và giao sớm.</div>}
          </div>
        </div>
        <div className="card-footer row-between">
          <span className="small muted">Bạn có thể thanh toán sau trong mục “Đơn hàng của tôi”.</span>
          <Link to={`/account/orders/${order.orderId}`} className="btn btn-outline btn-sm">Xem chi tiết đơn</Link>
        </div>
      </div>
      <div className="center mt-16"><button className="btn btn-ghost" onClick={() => navigate('/products')}>Tiếp tục mua sắm</button></div>
    </div>
  );
}
