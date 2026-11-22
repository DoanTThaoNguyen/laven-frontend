import { useEffect, useRef, useState } from 'react';
import { ErrorBox } from '../../components/ui.jsx';
import { previewOrder } from '../../services/orderService.js';
import { discountText, money, todayStr } from '../../utils/format.js';

const slots = [
  { key: 'orderCode', type: 'ORDER', field: 'orderPromotion', label: 'Mã giảm đơn hàng' },
  { key: 'shippingCode', type: 'SHIPPING', field: 'shippingPromotion', label: 'Mã giảm phí vận chuyển' },
];

async function checkCode(context, slot, code) {
  const result = await previewOrder({ ...context, [slot.key]: code });
  if (result.errors?.[slot.key]) throw new Error(result.errors[slot.key]);
  const promotion = result[slot.field];
  if (!promotion) throw new Error('Mã ưu đãi không áp dụng được cho đơn này.');
  return { key: slot.key, code: promotion.promotionCode ?? promotion.code ?? code };
}

export default function CheckoutPromotions({ promotions, context, codes, onChange, onChecking, productTotal, errors, submitting }) {
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [checking, setChecking] = useState(false);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const today = todayStr();
  const eligible = (promotions.data ?? []).filter((item) => item.code && item.status && !item.used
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
          throw new Error(messages.find((message) => !/không (phải|đúng) (?:là )?(?:loại|mã giảm)/i.test(message))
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
        return (
          <label className="field" key={key}>
            <span className="label">{label}</span>
            <select className="select" value={selected} disabled={checking || submitting}
              aria-invalid={Boolean(errors?.[key])} onChange={(event) => { setFeedback(null); onChange(key, event.target.value); }}>
              <option value="">{promotions.loading ? 'Đang tải mã…' : choices.length ? 'Không áp dụng mã' : 'Chưa có mã đủ điều kiện'}</option>
              {selected && !choices.some((item) => item.code === selected) && <option value={selected}>{selected}</option>}
              {choices.map((item) => <option key={item.code} value={item.code}>{item.code} · {discountText(item)}</option>)}
            </select>
            {errors?.[key] && <span className="field-error">{errors[key]}</span>}
          </label>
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
