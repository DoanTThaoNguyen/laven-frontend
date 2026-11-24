// [TV1] UC18 – Quản lý sản phẩm và hình ảnh (thêm, sửa, ngừng bán – không xóa).
import { useEffect, useState } from 'react';
import { Link, navigate, buildQuery } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, Empty, Field, usePaged, Pager, ReasonModal, ProductImage, Badge, ErrorBox } from '../../components/ui.jsx';
import { listProductsAdmin, getProductAdmin, saveProduct, setProductStatus, listCategoriesAdmin, createProductDraft } from '../../services/productAdminService.js';
import { calcSalePrice } from '../../utils/pricing.js';
import { useToast } from '../../store/hooks.js';
import { money } from '../../utils/format.js';

export function AdminProductsPage({ query }) {
  const f = query;
  const set = (p) => navigate('/admin/products' + buildQuery({ ...f, ...p }));
  const { data, loading, error } = useAsync(() => listProductsAdmin(f), [JSON.stringify(f)]);
  const cats = useAsync(() => listCategoriesAdmin(), []);
  const paged = usePaged(data, 12);
  const [kw, setKw] = useState(f.keyword || '');
  return (
    <AdminLayout title="Sản phẩm" actions={<Link to="/admin/products/new" className="btn btn-primary btn-sm"><Icon name="plus" size={16} /> Thêm sản phẩm</Link>}>
      <div className="card">
        <div className="toolbar">
          <form className="row" onSubmit={(e) => { e.preventDefault(); set({ keyword: kw }); }}>
            <input className="input" style={{ width: 260 }} placeholder="Tên, thương hiệu hoặc mã sản phẩm" value={kw} onChange={(e) => setKw(e.target.value)} />
            <button className="btn btn-outline btn-sm"><Icon name="search" size={16} /></button>
          </form>
          <select className="select" value={f.category || ''} onChange={(e) => set({ category: e.target.value })}>
            <option value="">Mọi loại</option>{cats.data?.map((c) => <option key={c.categoryId} value={c.categoryId}>{c.categoryName}</option>)}
          </select>
          <select className="select" value={f.status || ''} onChange={(e) => set({ status: e.target.value })}>
            <option value="">Mọi trạng thái</option><option value="on">Đang bán</option><option value="draft">Bản nháp</option><option value="off">Ngừng bán</option>
          </select>
          <span className="muted small" style={{ marginLeft: 'auto' }}>{data?.length ?? 0} sản phẩm</span>
        </div>
        {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : !data?.length ? <Empty title="Không có sản phẩm" /> : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Sản phẩm</th><th>Loại</th><th className="right">Giá nhập</th><th className="right">Giá bán</th><th className="right">Sau KM</th><th className="right">Tồn kho</th><th>Trạng thái</th></tr></thead>
                <tbody>
                  {paged.items.map((p) => (
                    <tr key={p.productId} className="clickable" onClick={() => navigate(`/admin/products/${p.productId}`)}>
                      <td><div className="row"><div className="thumb" style={{ width: 44, height: 44 }}><ProductImage product={p} /></div><div><div className="bold small">{p.brand} {p.productName}</div></div></div></td>
                      <td className="small">{p.categoryName}</td>
                      <td className="right small">{money(p.originalPrice)}</td>
                      <td className="right small">{money(p.salePrice)}</td>
                      <td className="right bold" style={p.discount ? { color: 'var(--danger)' } : undefined}>{money(p.finalPrice)}</td>
                      <td className="right"><span className={p.totalStock <= 5 ? 'bold' : ''} style={p.totalStock <= 5 ? { color: 'var(--warning)' } : undefined}>{p.totalStock}</span></td>
                      <td>{p.status ? <Badge tone="success">Đang bán</Badge> : <Badge tone="neutral">{p.expectedImageCount != null ? 'Bản nháp' : 'Ngừng bán'}</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager p={paged} />
          </>
        )}
      </div>
    </AdminLayout>
  );
}

const EMPTY = { productName: '', categoryId: '', brand: '', origin: '', material: '', originalPrice: '', description: '', waterResistance: '', wheel: '', zipper: '', warranty: '', maxQuantityPerOrder: 5 };

export function AdminProductFormPage({ params }) {
  const isNew = !params.id;
  const toast = useToast();
  const cats = useAsync(() => listCategoriesAdmin(), []);
  const prod = useAsync(() => (isNew ? Promise.resolve(null) : getProductAdmin(params.id)), [params.id]);
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [requestId] = useState(() => crypto.randomUUID());
  const p = prod.data;
  const draft = p?.expectedImageCount != null;
  useEffect(() => {
    if (prod.data) setF(Object.fromEntries(Object.keys(EMPTY).map((key) => [key, prod.data[key] ?? EMPTY[key]])));
  }, [prod.data]);
  if (prod.loading) return <AdminLayout title="Sản phẩm"><Spinner /></AdminLayout>;
  if (prod.error) return <AdminLayout title="Sản phẩm"><p role="alert">{prod.error.message}</p></AdminLayout>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const cat = cats.data?.find((c) => c.categoryId === f.categoryId);
  const displayName = cat && f.brand.trim() && f.productName.trim()
    ? [cat.categoryName, f.brand.trim(), f.productName.trim()].join(' ')
    : '—';
  const sale = cat && Number(f.originalPrice) > 0 ? calcSalePrice(Number(f.originalPrice), cat.packagingCost) : 0; // giá bán dự kiến
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const details = { ...f, originalPrice: Number(f.originalPrice),
        maxQuantityPerOrder: Number(f.maxQuantityPerOrder || 5) };
      if (isNew) {
        const { categoryId, ...data } = details;
        const saved = await createProductDraft({ requestId, variants: [], imageCount: 0, product: { ...data, category: { categoryId } } });
        toast.success('Đã lưu bản nháp');
        navigate('/admin/inventory' + buildQuery({ product: saved.productId }));
      } else {
        await saveProduct({ ...details, productId: p.productId });
        toast.success('Đã lưu sản phẩm');
        prod.reload();
      }
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AdminLayout title={isNew ? 'Thêm sản phẩm' : `${p.brand} ${p.productName}`} actions={<Link to="/admin/products" className="btn btn-outline btn-sm"><Icon name="chevronLeft" size={16} /> Danh sách</Link>}>
      <form onSubmit={submit} className="grid-2" style={{ gridTemplateColumns: '1.6fr 1fr', alignItems: 'start' }}>
        <div className="stack" style={{ gap: 16 }}>
          <fieldset className="stack draft-fieldset" disabled={busy}>
          <div className="card">
            <div className="card-header"><h3>Thông tin cơ bản</h3></div>
            <div className="card-body form-grid">
              <Field label="Tên sản phẩm" required className="full"><input className="input" required value={f.productName} onChange={set('productName')} placeholder="VD: Magnum Eco" /></Field>
              <Field label="Loại sản phẩm" required>
                <select className="select" required value={f.categoryId} onChange={set('categoryId')}><option value="">Chọn loại sản phẩm</option>{cats.data?.filter((c) => c.status || c.categoryId === f.categoryId).map((c) => <option key={c.categoryId} value={c.categoryId}>{c.categoryName}</option>)}</select>
              </Field>
              <Field label="Thương hiệu" required><input className="input" required value={f.brand} onChange={set('brand')} /></Field>
              <div className="full draft-computed">
                <span className="small muted">Tên hiển thị</span>
                <output>{displayName}</output>
              </div>
              <Field label="Xuất xứ" required><input className="input" required value={f.origin} onChange={set('origin')} /></Field>
              <Field label="Chất liệu" required><input className="input" required value={f.material} onChange={set('material')} /></Field>
              <Field label="Mô tả" className="full"><textarea className="textarea" value={f.description} onChange={set('description')} /></Field>
            </div>
          </div>
          <div className="card">
            <div className="card-header"><h3>Đặc điểm</h3></div>
            <div className="card-body form-grid">
              <Field label="Khả năng chống nước"><input className="input" value={f.waterResistance} onChange={set('waterResistance')} placeholder="VD: Kháng nước IPX4" /></Field>
              <Field label="Bánh xe"><input className="input" value={f.wheel} onChange={set('wheel')} placeholder="VD: 4 bánh xoay 360 độ" /></Field>
              <Field label="Khóa kéo"><input className="input" value={f.zipper} onChange={set('zipper')} placeholder="VD: Khóa kéo YKK" /></Field>
              <Field label="Bảo hành"><input className="input" value={f.warranty} onChange={set('warranty')} placeholder="VD: 12 tháng" /></Field>
            </div>
          </div>
          </fieldset>
        </div>

        <div className="stack sticky" style={{ gap: 16, top: 88 }}>
          <div className="card">
            <div className="card-header"><h3>Giá & giới hạn</h3></div>
            <fieldset className="card-body stack draft-fieldset" style={{ gap: 14 }} disabled={busy}>
              <Field label="Giá nhập (đồng)" required hint="Phải lớn hơn 1.000 đồng"><input className="input" required min={1001} type="number" value={f.originalPrice} onChange={set('originalPrice')} /></Field>
              <div className="draft-computed">
                <span className="small muted">Giá bán</span>
                <output>{sale ? money(sale) : '—'}</output>
                <div className="xs muted">(Giá nhập + Phí đóng gói {cat ? money(cat.packagingCost) : '—'}) / 70%, làm tròn lên hàng nghìn</div>
                {p?.discount > 0 && <div className="small" style={{ color: 'var(--danger)' }}>Đang KM: {money(p.finalPrice)} ({p.bestPromotion?.name})</div>}
              </div>
              <Field label="Số lượng tối đa mỗi biến thể–màu / đơn" hint="Để trống thì mặc định 5"><input className="input" type="number" min={1} value={f.maxQuantityPerOrder} onChange={set('maxQuantityPerOrder')} /></Field>
            </fieldset>
            <div className="card-footer row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu…' : isNew ? 'Lưu và thêm biến thể' : 'Lưu thay đổi'}</button>
            </div>
          </div>
          {p && (
            <div className="card">
              <div className="card-header"><h3>Trạng thái</h3>{p.status ? <Badge tone="success">Đang bán</Badge> : <Badge tone="neutral">{draft ? 'Bản nháp' : 'Ngừng bán'}</Badge>}</div>
              <div className="card-body stack">
                {!p.status && !draft && <div className="small"><span className="muted">Lý do: </span>{p.stopSellingReason}</div>}
                {p.variants && p.colors && <div className="small muted">{p.variants.length} kích thước · {p.colors.length} màu · tồn {p.totalStock}</div>}
                <Link to={`/admin/inventory?product=${p.productId}`} className="btn btn-outline btn-sm"><Icon name="layers" size={16} /> Quản lý biến thể & tồn kho</Link>
                {!draft && (p.status
                  ? <button type="button" className="btn btn-outline btn-sm" style={{ color: 'var(--danger)' }} onClick={() => setStopping(true)}>Ngừng bán</button>
                  : <button type="button" className="btn btn-success btn-sm" onClick={async () => { await setProductStatus(p.productId, true); toast.success('Đã mở bán lại'); prod.reload(); }}>Mở bán lại</button>)}
              </div>
            </div>
          )}
        </div>
      </form>
      {stopping && <ReasonModal title="Ngừng bán sản phẩm" label="Lý do ngừng bán" danger confirmText="Ngừng bán"
        suggestions={['Hãng ngừng sản xuất mẫu này', 'Hết hợp đồng phân phối', 'Sản phẩm lỗi hàng loạt']}
        onClose={() => setStopping(false)} onSubmit={async (r) => { await setProductStatus(p.productId, false, r); toast.info('Đã ngừng bán'); prod.reload(); }} />}
    </AdminLayout>
  );
}
