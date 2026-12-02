import { useEffect, useRef, useState } from 'react';
import { ErrorBox } from '../../components/ui.jsx';
import { previewOrder } from '../../services/orderService.js';
import { discountText, money, todayStr } from '../../utils/format.js';

const slots = [
  { key: 'orderCode', type: 'ORDER', field: 'orderPromotion', label: 'Mã giảm đơn hàng' },
  { key: 'shippingCode', type: 'SHIPPING', field: 'shippingPromotion', label: 'Mã giảm phí vận chuyển' },
];

/** Gọi xem trước với mã đặt vào ô ORDER hoặc SHIPPING; backend trả 400 kèm lý do nếu mã không dùng được */
async function checkCode(context, slot, code) {
  const result = await previewOrder({ ...context, [slot.key]: code });
  const promotion = result[slot.field];
  if (!promotion) throw new Error('Mã ưu đãi không áp dụng được cho đơn này.');
  return { key: slot.key, code: promotion.promotionCode };
}

export default function CheckoutPromotions({ promotions, context, codes, onChange, onChecking, productTotal, submitting,
  suggestions = {}, touched = {}, onUseSuggestion }) {
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [checking, setChecking] = useState(false);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const today = todayStr();
  const eligible = (promotions.data ?? []).filter((item) => item.code && item.status
    && (!item.startDate || item.startDate <= today) && (!item.endDate || item.endDate >= today)
    && (item.minOrderValue ?? 0) <= productTotal);

  async function apply() {
    const code = input.trim();
    if (!code || checking || submitting || !context.receiverCity) return;
    setChecking(true);
    onChecking(true);
    setFeedback(null);
    try {
      const known = promotions.data?.find((item) => item.code?.toUpperCase() === code.toUpperCase());
      const slot = slots.find(({ type }) => type === known?.applyType);
      let verified;
      if (slot) {
        verified = await checkCode(context, slot, code);
      } else {
        const results = await Promise.allSettled(slots.map((candidate) => checkCode(context, candidate, code)));
        verified = results.find(({ status }) => status === 'fulfilled')?.value;
        if (!verified) {
          const messages = [...new Set(results.map(({ reason }) => reason?.message).filter(Boolean))];
          // Mã chỉ hợp lệ ở một ô nên ô còn lại luôn báo "không áp dụng cho loại này" → ưu tiên lý do thật
          throw new Error(messages.find((message) => !/cho loại này/i.test(message))
            || 'Mã ưu đãi không áp dụng được cho đơn này.');
        }
      }
      if (!alive.current) return;
      onChange(verified.key, verified.code);
      setInput('');
      setFeedback({ text: `Đã chọn mã ${verified.code}.` });
    } catch (failure) {
      if (alive.current) setFeedback({ error: failure.message });
    } finally {
      if (alive.current) { setChecking(false); onChecking(false); }
    }
  }

  return (
    <div className="checkout-promotions stack">
      <ErrorBox error={promotions.error} />
      {slots.map(({ key, type, label }) => {
        const choices = eligible.filter((item) => item.applyType === type);
        const selected = codes[key];
        const best = suggestions[key];
        const bestCode = best?.promotionCode;
        const isBest = (code) => code && code === bestCode;
        return (
          <div className="field" key={key}>
            <label className="label" htmlFor={`checkout-${key}`}>{label}</label>
            <select className="select" id={`checkout-${key}`} value={selected} disabled={checking || submitting}
              onChange={(event) => { setFeedback(null); onChange(key, event.target.value); }}>
              <option value="">{promotions.loading ? 'Đang tải mã…' : choices.length || bestCode ? 'Không áp dụng mã' : 'Chưa có mã đủ điều kiện'}</option>
              {selected && !choices.some((item) => item.code === selected) && <option value={selected}>{selected}{isBest(selected) ? ' (giảm nhiều nhất)' : ''}</option>}
              {bestCode && bestCode !== selected && !choices.some((item) => item.code === bestCode) && <option value={bestCode}>{bestCode} (giảm nhiều nhất)</option>}
              {choices.map((item) => <option key={item.code} value={item.code}>{item.code} · {discountText(item)}{isBest(item.code) ? ' (giảm nhiều nhất)' : ''}</option>)}
            </select>
            {best && isBest(selected) && !touched[key] && (
              <span className="hint" role="status">Hệ thống đã chọn mã giảm nhiều nhất: {bestCode} (−{money(best.discountAmount)}). Bạn có thể đổi mã khác.</span>
            )}
            {best && !isBest(selected) && (
              <span className="hint">Mã giảm nhiều nhất: <strong>{bestCode}</strong> (−{money(best.discountAmount)}).{' '}
                <button type="button" className="link" style={{ background: 'none', border: 0, padding: 0, font: 'inherit' }}
                  disabled={checking || submitting} onClick={() => { setFeedback(null); onUseSuggestion?.(key); }}>Dùng mã này</button>
              </span>
            )}
          </div>
        );
      })}
      <div className="field">
        <label className="label" htmlFor="checkout-manual-code">Nhập mã ưu đãi</label>
        <div className="checkout-code-entry">
          <input className="input" id="checkout-manual-code" value={input} autoComplete="off" disabled={checking || submitting}
            onChange={(event) => { setInput(event.target.value); setFeedback(null); }}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void apply(); } }}
            placeholder="Nhập mã của bạn" />
          <button type="button" className="btn btn-outline" disabled={checking || submitting || !input.trim() || !context.receiverCity}
            onClick={apply}>{checking ? 'Đang kiểm tra…' : 'Áp dụng'}</button>
        </div>
        <span className="hint">{context.receiverCity
          ? 'Mỗi đơn dùng một mã giảm đơn hàng và một mã giảm phí vận chuyển. Mã nhập tay sẽ thay mã cùng loại.'
          : 'Chọn tỉnh / thành phố để kiểm tra mã.'}</span>
        {feedback?.error && <span className="field-error" role="alert">{feedback.error}</span>}
        {feedback?.text && <span className="hint" role="status">{feedback.text}</span>}
      </div>
    </div>
  );
}
