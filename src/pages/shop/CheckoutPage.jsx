import PurchaseHeader from './PurchaseHeader.jsx';
import CheckoutPromotions from './CheckoutPromotions.jsx';
import { useEffect, useState } from 'react';
import { Link, navigate } from '../../router.jsx';
import { Empty, ErrorBox, Spinner, useAsync } from '../../components/ui.jsx';
import { useAuth, useCart } from '../../store/hooks.js';
import { createOrder, previewOrder } from '../../services/orderService.js';
import { getShipCosts } from '../../services/productService.js';
import { getMyPromotions } from '../../services/promotionService.js';
import { money } from '../../utils/format.js';

function checkoutKeys() {
  try {
    const keys = JSON.parse(sessionStorage.getItem('laven_checkout_keys'));
    return Array.isArray(keys) ? keys : [];
  } catch {
    return [];
  }
}

export default function CheckoutPage() {
  const { user } = useAuth();
  const cart = useCart();
  const cities = useAsync(getShipCosts, []);
  const promotions = useAsync(getMyPromotions, []);
  const [keys] = useState(checkoutKeys);
  const lines = cart.lines.filter((line) => keys.includes(line.key) && !line.unavailable);
  const [receiver, setReceiver] = useState({
    receiverName: user.fullName || '', receiverPhone: user.phone || '',
    receiverCity: user.city || '', receiverWard: user.ward || '', receiverAddressLine: user.addressLine || '',
  });
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [note, setNote] = useState('');
  const [codes, setCodes] = useState({ orderCode: '', shippingCode: '' });
  const [checkingCode, setCheckingCode] = useState(false);
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const context = {
    items: lines.map(({ variantId, colorId, quantity }) => ({ variantId, colorId, quantity })),
    receiverCity: receiver.receiverCity,
    paymentMethod,
  };
  const contextKey = JSON.stringify(context);
  useEffect(() => { setCheckingCode(false); }, [contextKey]);
  const request = JSON.stringify({ ...context, ...codes });

  useEffect(() => {
    const payload = JSON.parse(request);
    if (!payload.receiverCity || !payload.items.length) return;
    let active = true;
    const timer = setTimeout(() => {
      previewOrder(payload).then(
        (data) => { if (active) setQuote({ request, data }); },
        (failure) => { if (active) setQuote({ request, error: failure }); },
      );
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [request]);

  const currentQuote = quote?.request === request ? quote : null;
  const totals = currentQuote?.data;
  const ready = Boolean(totals);

  // Gợi ý mã giảm nhiều nhất (backend trả trong kết quả xem trước). Ô mã nào khách chưa tự chọn
  // thì hệ thống tự điền mã gợi ý; khách tự chọn / bỏ mã rồi thì không điền đè nữa.
  const [touched, setTouched] = useState({ orderCode: false, shippingCode: false });
  const suggestions = {
    orderCode: totals?.suggestedOrderPromotion ?? null,
    shippingCode: totals?.suggestedShippingPromotion ?? null,
  };
  const suggestedKey = `${suggestions.orderCode?.promotionCode ?? ''}|${suggestions.shippingCode?.promotionCode ?? ''}`;
  useEffect(() => {
    if (!totals) return;
    setCodes((previous) => {
      const next = { ...previous };
      for (const key of ['orderCode', 'shippingCode']) {
        if (!touched[key]) next[key] = suggestions[key]?.promotionCode ?? '';
      }
      return next.orderCode === previous.orderCode && next.shippingCode === previous.shippingCode ? previous : next;
    });
  }, [suggestedKey, Boolean(totals), touched]); // eslint-disable-line react-hooks/exhaustive-deps
  // Mã tự điền không còn dùng được (ví dụ khách bớt món, đơn không đạt tối thiểu) → bỏ mã đó để xem trước lại và nhận gợi ý mới
  useEffect(() => {
    if (!currentQuote?.error) return;
    setCodes((previous) => {
      const next = { ...previous };
      for (const key of ['orderCode', 'shippingCode']) if (!touched[key]) next[key] = '';
      return next.orderCode === previous.orderCode && next.shippingCode === previous.shippingCode ? previous : next;
    });
  }, [currentQuote?.error, touched]);
  const applySuggestion = (key) => {
    setTouched((previous) => ({ ...previous, [key]: false }));
    setCodes((previous) => ({ ...previous, [key]: suggestions[key]?.promotionCode ?? '' }));
  };
  // Có kết quả xem trước thì hiện đúng đơn giá backend tính (đã trừ khuyến mãi sản phẩm)
  const summaryLines = totals?.items?.map((item) => ({
    key: `${item.variantId}|${item.colorId}`, name: item.productDisplayName,
    options: [item.size, item.colorName].filter(Boolean).join(' · '), quantity: item.quantity, subtotal: item.subtotal,
  })) ?? lines.map((line) => ({ key: line.key, name: line.product?.displayName, quantity: line.quantity, subtotal: line.subtotal }));

  async function submit(event) {
    event.preventDefault();
    if (!ready || busy || checkingCode) return;
    setError(null);
    setBusy(true);
    const { items, orderCode, shippingCode } = JSON.parse(request);
    try {
      const order = await createOrder({ items, receiver, note, paymentMethod, orderCode, shippingCode });
      sessionStorage.removeItem('laven_checkout_keys');
      void cart.reload().catch(() => {});
      navigate(paymentMethod === 'BANK_TRANSFER' ? `/payment/${order.orderId}` : `/account/orders/${order.orderId}`);
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  const updateReceiver = (event) => {
    const { name, value } = event.target;
    setReceiver((previous) => ({ ...previous, [name]: value }));
  };

  if (cart.loading && !lines.length) return <Spinner />;
  if (!lines.length) return (
    <div className="container page"><div className="card">
      <Empty icon="bag" title="Chưa có sản phẩm để đặt hàng">
        <Link to="/cart" className="btn btn-primary mt-16">Về giỏ hàng</Link>
      </Empty>
    </div></div>
  );

  const inputs = [
    ['receiverName', 'Họ và tên', { autoComplete: 'shipping name', maxLength: 50 }],
    ['receiverPhone', 'Số điện thoại', { type: 'tel', autoComplete: 'shipping tel', pattern: '0[0-9]{9}', title: '10 chữ số, bắt đầu bằng 0' }],
    ['receiverWard', 'Phường / xã', { autoComplete: 'shipping address-level3', maxLength: 100 }],
    ['receiverAddressLine', 'Số nhà, tên đường', { autoComplete: 'shipping address-line1', maxLength: 255 }],
  ];

  return (
    <div className="container page purchase-page">
      <PurchaseHeader step={1} title="Thông tin đặt hàng" />
      <form className="cart-layout" onSubmit={submit}>
        <div className="stack">
          <section className="card">
            <div className="card-header"><h2>Thông tin giao hàng</h2></div>
            <div className="card-body form-grid checkout-form-grid">
              {inputs.map(([name, label, attributes]) => (
                <label className="field" key={name}><span className="label">{label}</span>
                  <input className="input" name={name} required value={receiver[name]} onChange={updateReceiver} {...attributes} />
                </label>
              ))}
              <label className="field full"><span className="label">Tỉnh / thành phố</span>
                <select className="select" name="receiverCity" required autoComplete="shipping address-level1" value={receiver.receiverCity} onChange={updateReceiver}>
                  <option value="">{cities.loading ? 'Đang tải…' : 'Chọn tỉnh / thành phố'}</option>
                  {cities.data?.map(({ city, priceShip }) => <option key={city} value={city}>{city} · phí ship {money(priceShip)}</option>)}
                </select>
              </label>
              {cities.error && <div className="full"><ErrorBox error={cities.error} /></div>}
              <label className="field full"><span className="label">Ghi chú giao hàng (tùy chọn)</span>
                <textarea className="textarea" maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
              </label>
            </div>
          </section>
          <section className="card">
            <div className="card-header"><h2>Phương thức thanh toán</h2></div>
            <div className="card-body stack">
              {[['COD', 'Thanh toán khi nhận hàng'], ['BANK_TRANSFER', 'Chuyển khoản VietQR']].map(([method, label]) => (
                <label className={`pay-option ${paymentMethod === method ? 'active' : ''}`} key={method}>
                  <input type="radio" name="paymentMethod" checked={paymentMethod === method} onChange={() => setPaymentMethod(method)} /> {label}
                </label>
              ))}
            </div>
          </section>
        </div>
        <section className="card sticky purchase-summary">
          <div className="card-header"><h2>Đơn hàng của bạn</h2></div>
          <div className="card-body stack">
            {summaryLines.map((line) => <div className="summary-row" key={line.key}>
              <span>{line.name} × {line.quantity}{line.options && <><br /><small className="muted">{line.options}</small></>}</span><strong>{money(line.subtotal)}</strong>
            </div>)}
            <CheckoutPromotions key={contextKey} promotions={promotions} context={context} codes={codes} submitting={busy}
              productTotal={totals?.productTotal ?? lines.reduce((total, line) => total + line.subtotal, 0)}
              onChecking={setCheckingCode}
              suggestions={suggestions} touched={touched} onUseSuggestion={applySuggestion}
              onChange={(key, value) => {
                setError(null);
                setTouched((previous) => ({ ...previous, [key]: true }));
                setCodes((previous) => ({ ...previous, [key]: value }));
              }} />
            <div aria-live="polite">
              {totals && <div className="summary-row"><span>Tiền hàng</span><span>{money(totals.productTotal)}</span></div>}
              <div className="summary-row"><span>Phí vận chuyển</span><span>{totals ? money(totals.shippingFee) : 'Chọn tỉnh / thành phố'}</span></div>
              {totals?.orderDiscount > 0 && <div className="summary-row"><span>Giảm đơn hàng</span><span className="neg">−{money(totals.orderDiscount)}</span></div>}
              {totals?.shippingDiscount > 0 && <div className="summary-row"><span>Giảm phí vận chuyển</span><span className="neg">−{money(totals.shippingDiscount)}</span></div>}
              <div className="summary-row total"><span>Tổng thanh toán</span><span className="v">{totals ? money(totals.totalAmount) : '—'}</span></div>
            </div>
            <ErrorBox error={error || currentQuote?.error} />
            <button className="btn btn-primary btn-lg btn-block" disabled={!ready || busy || checkingCode}>{busy ? 'Đang gửi đơn…' : 'Xác nhận đặt hàng'}</button>
          </div>
        </section>
      </form>
    </div>
  );
}
