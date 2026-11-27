import PurchaseHeader from './PurchaseHeader.jsx';
// [TV2] UC03 / UC08 – Giỏ hàng. Khách chọn một số món để đặt (quy trình 7 bước 1).
import { useState } from 'react';
import { Link, navigate } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import { Empty, ErrorBox, QtyInput, ProductImage, Spinner } from '../../components/ui.jsx';
import { useCart, useToast, useAuth } from '../../store/hooks.js';
import { money } from '../../utils/format.js';

export default function CartPage() {
  const cart = useCart();
  const toast = useToast();
  const { user } = useAuth();
  const [excluded, setExcluded] = useState([]);
  const [busy, setBusy] = useState(false);
  // available = false (ngừng bán / hết hàng) thì không chọn được; còn cảnh báo "đã điều chỉnh số lượng" vẫn mua được
  const valid = cart.lines.filter((l) => !l.unavailable);

  const chosen = valid.filter((line) => !excluded.includes(line.key));
  const selected = chosen.map((line) => line.key);
  const total = chosen.reduce((s, l) => s + l.subtotal, 0);
  const allOn = valid.length > 0 && chosen.length === valid.length;

  const toggle = (key) => setExcluded((keys) => keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key]);
  async function mutate(action) {
    if (busy) return;
    setBusy(true);
    try { await action(); } catch (error) { toast.error(error.message); } finally { setBusy(false); }
  }

  const change = (line, quantity) => mutate(() => cart.update({ variantId: line.variantId, colorId: line.colorId, quantity }));
  const remove = (keys) => mutate(() => cart.remove(keys));

  function checkout() {
    if (busy || !selected.length) return;
    sessionStorage.setItem('laven_checkout_keys', JSON.stringify(selected));
    if (!user) { toast.info('Vui lòng đăng nhập để đặt hàng – giỏ hàng sẽ được giữ lại'); navigate('/login?redirect=/checkout'); return; }
    navigate('/checkout');
  }

  if (cart.loading && !cart.lines.length) return <Spinner />;
  if (cart.error && !cart.lines.length) {
    return (
      <div className="container page purchase-page">
        <PurchaseHeader step={0} title="Giỏ hàng" />
        <ErrorBox error={cart.error} />
        <button className="btn btn-outline mt-16" onClick={() => void cart.reload().catch(() => {})}>Thử tải lại</button>
      </div>
    );
  }
  if (!cart.lines.length) {
    return (
      <div className="container page purchase-page">
        <PurchaseHeader step={0} title="Giỏ hàng" />
        <div className="card"><Empty icon="bag" title="Giỏ hàng đang trống">
          <p>Hãy chọn cho mình một chiếc vali hoặc balo thật ưng ý.</p>
          <button className="btn btn-primary mt-8" onClick={() => navigate('/products')}>Tiếp tục mua sắm</button>
        </Empty></div>
      </div>
    );
  }

  return (
    <div className="container page purchase-page">
      <PurchaseHeader step={0} title="Giỏ hàng"><p className="muted mb-0">{cart.count} sản phẩm trong giỏ</p></PurchaseHeader>
      <ErrorBox error={cart.error} />
      {!user && <div className="alert alert-info mb-16 mt-8"><Icon name="info" size={18} /> Giỏ hàng đang lưu trên trình duyệt này. Đăng nhập để lưu giỏ vào tài khoản – các món sẽ được gộp tự động.</div>}

      <div className="cart-layout mt-16">
        <div className="card">
          <div className="card-header">
            <label className="checkbox"><input type="checkbox" checked={allOn} disabled={!valid.length} onChange={() => setExcluded(allOn ? valid.map((l) => l.key) : [])} /> Chọn tất cả ({valid.length})</label>
            {selected.length > 0 && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => remove(selected)}><Icon name="trash" size={16} /> Xóa đã chọn</button>}
          </div>
          {cart.lines.map((l) => {
            const detailTo = l.product?.productId
              ? `/products/${l.product.productId}?variantId=${encodeURIComponent(l.variantId)}&colorId=${encodeURIComponent(l.colorId)}`
              : null;
            return (
            <div className="cart-item" key={l.key} style={l.unavailable ? { opacity: .6 } : undefined}>
              <input type="checkbox" aria-label={`Chọn ${l.product?.displayName ?? "sản phẩm"}`} disabled={l.unavailable} checked={selected.includes(l.key)} onChange={() => toggle(l.key)} style={{ width: 18, height: 18, accentColor: 'var(--navy-800)' }} />
              {detailTo
                ? <Link to={detailTo} className="thumb" aria-label={`Xem chi tiết ${l.product.displayName}`}><ProductImage product={l.product} color={l.colorId} /></Link>
                : <div className="thumb"><ProductImage product={l.product} color={l.colorId} /></div>}
              <div>
                {detailTo
                  ? <Link to={detailTo} className="bold">{l.product.displayName}</Link>
                  : <strong>Sản phẩm không còn khả dụng</strong>}
                <div className="small muted row mt-8" style={{ gap: 8 }}>
                  <span>{l.variant?.size}</span>·<span className="swatch sm" style={{ background: l.colorId }} /> {l.color?.name}
                </div>
                {l.warning && <div className="small mt-8" style={{ color: l.unavailable ? 'var(--danger)' : 'var(--warning)' }}><Icon name="alert" size={14} /> {l.warning}</div>}
              </div>
              <QtyInput value={l.quantity} max={Math.max(1, Math.min(l.stock, l.maxQty))} onChange={(q) => change(l, q)} disabled={busy || l.unavailable} />
              <div className="right cart-line-price">
                <div className="price">{money(l.subtotal)}</div>
                <div className="xs muted">
                  {l.originalPrice > l.unitPrice && <s style={{ marginRight: 4 }}>{money(l.originalPrice)}</s>}
                  {money(l.unitPrice)} / cái
                </div>
              </div>
              <button className="btn btn-ghost btn-icon cart-line-remove" disabled={busy} onClick={() => remove([l.key])} aria-label={`Xóa ${l.product?.displayName ?? 'sản phẩm'}`}><Icon name="trash" size={18} /></button>
            </div>
            );
          })}
        </div>

        <div className="card sticky purchase-summary">
          <div className="card-header"><h3>Tóm tắt</h3></div>
          <div className="card-body">
            <div className="summary-row"><span className="muted">Đã chọn</span><span>{chosen.reduce((s, l) => s + l.quantity, 0)} sản phẩm</span></div>
            <div className="summary-row"><span className="muted">Tạm tính</span><span className="bold">{money(total)}</span></div>
            <div className="summary-row"><span className="muted">Phí vận chuyển</span><span className="muted">Tính ở bước sau</span></div>
            <div className="summary-row total"><span>Tổng tiền hàng</span><span className="v">{money(total)}</span></div>
            <button className="btn btn-primary btn-lg btn-block mt-16" disabled={busy || !selected.length} onClick={checkout}>Đặt hàng ({selected.length})</button>
            {!selected.length && <p className="small muted mt-8 mb-0">{valid.length ? 'Chọn ít nhất một món để đặt hàng.' : 'Giỏ hiện chưa có món nào có thể đặt.'}</p>}
            <button className="btn btn-ghost btn-block mt-8" onClick={() => navigate('/products')}>Tiếp tục mua sắm</button>
          </div>
        </div>
      </div>
    </div>
  );
}
