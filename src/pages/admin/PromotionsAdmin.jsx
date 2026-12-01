// [TV2] UC29 – Quản lý khuyến mãi công khai: PRODUCT (tự áp theo thương hiệu/loại/sản phẩm), ORDER và SHIPPING (cần mã).
import { useState } from 'react';
import { navigate, buildQuery } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, Empty, Field, Modal, Badge, usePaged, Pager } from '../../components/ui.jsx';
import { listPromotions, savePromotion, setPromotionStatus } from '../../services/promotionAdminService.js';
import { listProductsAdmin, listCategoriesAdmin } from '../../services/productAdminService.js';
import { getFilterOptions } from '../../services/productService.js';
import { useToast } from '../../store/hooks.js';
import { fmtDate, todayStr, APPLY_TYPE, DISCOUNT_TYPE, discountText, money } from '../../utils/format.js';

// Tên hiển thị sản phẩm trong ô chọn phạm vi khuyến mãi: "Thương hiệu Tên sản phẩm"
const productLabel = (x) => [x.brand, x.productName].filter(Boolean).join(' ') || x.productId;

function PromoModal({ p, onClose, onSave }) {
  const [f, setF] = useState(p || { name: '', description: '', applyType: 'ORDER', code: '', discountType: 'PERCENT', discountValue: '', minOrderValue: 0, maxDiscountValue: 0, startDate: todayStr(), endDate: '', maxOrderUsage: '', status: true, brands: [], categoryIds: [], productIds: [] });
  const [err, setErr] = useState('');
  const [pq, setPq] = useState('');
  const opts = useAsync(() => getFilterOptions(), []);
  const cats = useAsync(() => listCategoriesAdmin(), []);
  const prods = useAsync(() => listProductsAdmin({}), []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggle = (k, v) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
  const isProduct = f.applyType === 'PRODUCT';

  return (
    <Modal size="lg" title={p ? 'Sửa khuyến mãi' : 'Tạo khuyến mãi'} onClose={onClose} footer={<>
      <button className="btn btn-outline" onClick={onClose}>Hủy</button>
      <button className="btn btn-primary" onClick={async () => { try { await onSave(f); onClose(); } catch (e) { setErr(e.message); } }}>Lưu</button>
    </>}>
      <div className="form-grid">
        <Field label="Loại khuyến mãi" required className="full">
          <div className="chips">{Object.entries(APPLY_TYPE).map(([k, v]) => <button key={k} type="button" disabled={!!p} className={`chip ${f.applyType === k ? 'active' : ''}`} onClick={() => setF({ ...f, applyType: k })}>{v}</button>)}</div>
        </Field>
        <Field label="Tên chương trình" required className="full"><input className="input" value={f.name} onChange={set('name')} /></Field>
        <Field label="Mô tả" className="full"><input className="input" value={f.description || ''} onChange={set('description')} /></Field>
        {!isProduct && <Field label="Mã" hint="Để trống: hệ thống tự sinh 8 ký tự"><input className="input mono" value={f.code || ''} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></Field>}
        <Field label="Kiểu giảm" required>
          <select className="select" value={f.discountType} onChange={set('discountType')}>{Object.entries(DISCOUNT_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Field>
        <Field label={f.discountType === 'PERCENT' ? 'Phần trăm giảm (%)' : 'Số tiền giảm (đồng)'} required><input className="input" type="number" value={f.discountValue} onChange={set('discountValue')} /></Field>
        {f.discountType === 'PERCENT' && <Field label="Giảm tối đa (đồng)" hint="0 = không giới hạn"><input className="input" type="number" value={f.maxDiscountValue} onChange={set('maxDiscountValue')} /></Field>}
        {!isProduct && <Field label="Giá trị đơn tối thiểu" hint="So với tiền hàng sau KM sản phẩm"><input className="input" type="number" value={f.minOrderValue} onChange={set('minOrderValue')} /></Field>}
        {!isProduct && <Field label="Số khách tối đa được dùng" hint="Mỗi khách dùng 1 lần. Đạt mức thì mã tự tắt"><input className="input" type="number" value={f.maxOrderUsage ?? ''} onChange={set('maxOrderUsage')} /></Field>}
        <Field label="Ngày bắt đầu" required><input className="input" type="date" value={f.startDate} onChange={set('startDate')} /></Field>
        <Field label="Ngày kết thúc" required><input className="input" type="date" value={f.endDate} onChange={set('endDate')} /></Field>
        {isProduct && (
          <div className="full stack">
            <div className="alert alert-info small"><Icon name="info" size={16} /> Sản phẩm thuộc phạm vi nếu khớp thương hiệu, loại hoặc được chọn riêng. Chọn cả thương hiệu và loại thì phải khớp cả hai. Mỗi sản phẩm chỉ lấy mức giảm cao nhất.</div>
            <Field label="Thương hiệu"><div className="chips">{opts.data?.brands.map((b) => <button key={b} type="button" className={`chip ${f.brands.includes(b) ? 'active' : ''}`} onClick={() => toggle('brands', b)}>{b}</button>)}</div></Field>
            <Field label="Loại sản phẩm"><div className="chips">{cats.data?.map((c) => <button key={c.categoryId} type="button" className={`chip ${f.categoryIds.includes(c.categoryId) ? 'active' : ''}`} onClick={() => toggle('categoryIds', c.categoryId)}>{c.categoryName}</button>)}</div></Field>
            <Field label="Sản phẩm cụ thể">
              <div className="chips mb-8">{f.productIds.map((id) => { const x = prods.data?.find((y) => y.productId === id); return <button key={id} type="button" className="chip active" onClick={() => toggle('productIds', id)}>{x ? productLabel(x) : id} <Icon name="x" size={12} /></button>; })}</div>
              <input className="input input-sm" placeholder="Gõ để tìm và thêm sản phẩm…" value={pq} onChange={(e) => setPq(e.target.value)} />
              {pq && <div className="card mt-8" style={{ maxHeight: 160, overflow: 'auto' }}>
                {/* API /api/staff/products không trả displayName: tự ghép "thương hiệu + tên", tìm cả theo mã sản phẩm */}
                {(prods.data || []).filter((x) => `${productLabel(x)} ${x.productId}`.toLowerCase().includes(pq.trim().toLowerCase()) && !f.productIds.includes(x.productId)).slice(0, 8).map((x) => (
                  <div key={x.productId} className="chat-list-item" style={{ padding: '8px 12px' }} onClick={() => { toggle('productIds', x.productId); setPq(''); }}><span className="small">{productLabel(x)}</span> <span className="xs muted mono">{x.productId}</span></div>
                ))}
              </div>}
            </Field>
          </div>
        )}
      </div>
      {err && <div className="alert alert-danger mt-16">{err}</div>}
    </Modal>
  );
}

export default function PromotionsAdminPage({ query }) {
  const f = query;
  const set = (p) => navigate('/admin/promotions' + buildQuery({ ...f, ...p }));
  // Backend trả toàn bộ khuyến mãi công khai → lọc theo loại / trạng thái / từ khóa ngay trên giao diện
  const all = useAsync(() => listPromotions(), []);
  const { loading, reload } = all;
  const kwLower = (f.keyword || '').toLowerCase();
  const data = (all.data || [])
    .filter((p) => !f.applyType || p.applyType === f.applyType)
    .filter((p) => (f.status === 'on' ? p.status : f.status === 'off' ? !p.status : true))
    .filter((p) => !kwLower || p.name.toLowerCase().includes(kwLower) || (p.code || '').toLowerCase().includes(kwLower))
    .sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)));
  const toast = useToast();
  const [modal, setModal] = useState(null);
  const [kw, setKw] = useState(f.keyword || '');
  const paged = usePaged(data, 12);
  const today = todayStr();
  const stateOf = (p) => (!p.status ? ['neutral', 'Tắt'] : p.endDate < today ? ['neutral', 'Hết hạn'] : p.startDate > today ? ['info', 'Sắp diễn ra'] : ['success', 'Đang chạy']);

  return (
    <AdminLayout title="Khuyến mãi" actions={<button className="btn btn-primary btn-sm" onClick={() => setModal({})}><Icon name="plus" size={16} /> Tạo khuyến mãi</button>}>
      <div className="card">
        <div className="tabs" style={{ padding: '0 12px' }}>
          <button className={`tab ${!f.applyType ? 'active' : ''}`} onClick={() => set({ applyType: '' })}>Tất cả</button>
          {Object.entries(APPLY_TYPE).map(([k, v]) => <button key={k} className={`tab ${f.applyType === k ? 'active' : ''}`} onClick={() => set({ applyType: k })}>{v}</button>)}
        </div>
        <div className="toolbar">
          <form className="row" onSubmit={(e) => { e.preventDefault(); set({ keyword: kw }); }}><input className="input" placeholder="Tên hoặc mã" value={kw} onChange={(e) => setKw(e.target.value)} /><button className="btn btn-outline btn-sm"><Icon name="search" size={16} /></button></form>
          <select className="select" value={f.status || ''} onChange={(e) => set({ status: e.target.value })}><option value="">Mọi trạng thái</option><option value="on">Đang bật</option><option value="off">Đang tắt</option></select>
        </div>
        {loading ? <Spinner /> : !data.length ? <Empty icon="tag" title="Chưa có khuyến mãi" /> : (
          <>
            <table className="table">
              <thead><tr><th>Chương trình</th><th>Loại</th><th>Mã</th><th>Mức giảm</th><th>Thời gian</th><th className="right">Số khách tối đa</th><th>Trạng thái</th><th /></tr></thead>
              <tbody>
                {paged.items.map((p) => {
                  const [tone, label] = stateOf(p);
                  return (
                    <tr key={p.promotionId}>
                      <td><div className="bold small">{p.name}</div><div className="xs muted">{p.applyType === 'PRODUCT' ? [(p.brands || []).join(', '), (p.categoryIds || []).join(', '), p.productIds?.length ? `${p.productIds.length} SP` : ''].filter(Boolean).join(' · ') || 'Chưa chọn phạm vi' : p.minOrderValue ? `Đơn từ ${money(p.minOrderValue)}` : 'Không yêu cầu tối thiểu'}</div></td>
                      <td><Badge tone="info" plain>{APPLY_TYPE[p.applyType]}</Badge></td>
                      <td className="mono bold">{p.code || '—'}</td>
                      <td className="small">{discountText(p)}</td>
                      <td className="small nowrap">{fmtDate(p.startDate)} – {fmtDate(p.endDate)}</td>
                      <td className="right small">{p.applyType === 'PRODUCT' ? '—' : p.maxOrderUsage ?? 'Không giới hạn'}</td>
                      <td><Badge tone={tone}>{label}</Badge></td>
                      <td className="right nowrap">
                        <button className="btn btn-ghost btn-sm" onClick={() => setModal({ p })}><Icon name="edit" size={16} /></button>
                        <button className="btn btn-ghost btn-sm" title={p.status ? 'Tắt' : 'Bật'} onClick={async () => { try { await setPromotionStatus(p, !p.status); toast.success(p.status ? 'Đã tắt khuyến mãi' : 'Đã bật khuyến mãi'); reload(); } catch (e) { toast.error(e.message); } }}>
                          <Icon name={p.status ? 'lock' : 'unlock'} size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Pager p={paged} />
          </>
        )}
      </div>
      {modal && <PromoModal p={modal.p} onClose={() => setModal(null)} onSave={async (x) => { await savePromotion(x); toast.success('Đã lưu khuyến mãi'); reload(); }} />}
    </AdminLayout>
  );
}
