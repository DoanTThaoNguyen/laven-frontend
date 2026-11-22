// [TV1] UC18 – Quản lý sản phẩm và hình ảnh (thêm, sửa, ngừng bán – không xóa).
import { useEffect, useState } from 'react';
import { Link, navigate, buildQuery } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, Empty, Field, usePaged, Pager, ReasonModal, ProductImage, Badge } from '../../components/ui.jsx';
import { listProductsAdmin, getProductAdmin, saveProduct, setProductStatus, listCategoriesAdmin } from '../../services/productAdminService.js';
import { calcSalePrice } from '../../utils/pricing.js';
import { useToast } from '../../store/hooks.js';
import { money } from '../../utils/format.js';

export function AdminProductsPage({ query }) {
  const f = query;
  const set = (p) => navigate('/admin/products' + buildQuery({ ...f, ...p }));
  const { data, loading } = useAsync(() => listProductsAdmin(f), [JSON.stringify(f)]);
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
            <option value="">Mọi trạng thái</option><option value="on">Đang bán</option><option value="off">Ngừng bán</option>
          </select>
          <span className="muted small" style={{ marginLeft: 'auto' }}>{data?.length ?? 0} sản phẩm</span>
        </div>
        {loading ? <Spinner /> : !data.length ? <Empty title="Không có sản phẩm" /> : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Sản phẩm</th><th>Loại</th><th className="right">Giá nhập</th><th className="right">Giá bán</th><th className="right">Sau KM</th><th className="right">Tồn kho</th><th>Trạng thái</th></tr></thead>
                <tbody>
                  {paged.items.map((p) => (
                    <tr key={p.productId} className="clickable" onClick={() => navigate(`/admin/products/${p.productId}`)}>
                      <td><div className="row"><div className="thumb" style={{ width: 44, height: 44 }}><ProductImage product={p} /></div><div><div className="bold small">{p.brand} {p.productName}</div><div className="xs muted mono">{p.productId}</div></div></div></td>
                      <td className="small">{p.categoryName}</td>
                      <td className="right small">{money(p.originalPrice)}</td>
                      <td className="right small">{money(p.salePrice)}</td>
                      <td className="right bold" style={p.discount ? { color: 'var(--danger)' } : undefined}>{money(p.finalPrice)}</td>
                      <td className="right"><span className={p.totalStock <= 5 ? 'bold' : ''} style={p.totalStock <= 5 ? { color: 'var(--warning)' } : undefined}>{p.totalStock}</span></td>
                      <td>{p.status ? <Badge tone="success">Đang bán</Badge> : <Badge tone="neutral">Ngừng bán</Badge>}</td>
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
  useEffect(() => { if (prod.data) setF({ ...EMPTY, ...Object.fromEntries(Object.entries(prod.data).map(([k, v]) => [k, v ?? ''])) }); }, [prod.data]);
  if (prod.loading) return <AdminLayout title="Sản phẩm"><Spinner /></AdminLayout>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const cat = cats.data?.find((c) => c.categoryId === f.categoryId);
  const sale = cat && Number(f.originalPrice) > 0 ? calcSalePrice(Number(f.originalPrice), cat.packagingCost) : 0; // giá bán dự kiến
  const p = prod.data;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const saved = await saveProduct({ ...f, productId: p?.productId });
      toast.success(isNew ? 'Đã thêm sản phẩm. Hãy thêm biến thể và tồn kho.' : 'Đã lưu sản phẩm');
      if (isNew) navigate(`/admin/inventory?product=${saved.productId}`); else prod.reload();
    } catch (x) { toast.error(x.message); } finally { setBusy(false); }
  }

  return (
    <AdminLayout title={isNew ? 'Thêm sản phẩm' : `${p.brand} ${p.productName}`} actions={<Link to="/admin/products" className="btn btn-outline btn-sm"><Icon name="chevronLeft" size={16} /> Danh sách</Link>}>
      <form onSubmit={submit} className="grid-2" style={{ gridTemplateColumns: '1.6fr 1fr', alignItems: 'start' }}>
        <div className="stack" style={{ gap: 16 }}>
          <div className="card">
            <div className="card-header"><h3>Thông tin cơ bản</h3>{p && <span className="mono small muted">{p.productId}</span>}</div>
            <div className="card-body form-grid">
              <Field label="Tên sản phẩm" required className="full"><input className="input" value={f.productName} onChange={set('productName')} placeholder="VD: Magnum Eco" /></Field>
              <Field label="Loại sản phẩm" required>
                <select className="select" value={f.categoryId} onChange={set('categoryId')}><option value="">-- Chọn --</option>{cats.data?.filter((c) => c.status || c.categoryId === f.categoryId).map((c) => <option key={c.categoryId} value={c.categoryId}>{c.categoryName}</option>)}</select>
              </Field>
              <Field label="Thương hiệu" required><input className="input" value={f.brand} onChange={set('brand')} /></Field>
              <Field label="Xuất xứ"><input className="input" value={f.origin} onChange={set('origin')} /></Field>
              <Field label="Chất liệu"><input className="input" value={f.material} onChange={set('material')} /></Field>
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
          <div className="card">
            <div className="card-header"><h3>Hình ảnh</h3><span className="xs muted">jpg/png/webp ≤ 5MB · lưu trên Cloudinary</span></div>
            <div className="card-body">
              <div className="row wrap">
                {p && [0, 1, 2].map((i) => <div key={i} className="thumb" style={{ width: 96, height: 96 }}><ProductImage product={p} index={i} /></div>)}
                <label className="thumb" style={{ width: 96, height: 96, display: 'grid', placeItems: 'center', cursor: 'pointer', borderStyle: 'dashed', background: '#fff' }}>
                  <span className="center xs muted"><Icon name="upload" size={22} /><br />Tải ảnh</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => toast.info(`Đã chọn ${e.target.files.length} ảnh – sẽ tải lên Cloudinary khi nối backend`)} />
                </label>
              </div>
            </div>
          </div>
        </div>

        <div className="stack sticky" style={{ gap: 16, top: 88 }}>
          <div className="card">
            <div className="card-header"><h3>Giá & giới hạn</h3></div>
            <div className="card-body stack" style={{ gap: 14 }}>
              <Field label="Giá nhập (đồng)" required hint="Phải lớn hơn 1.000 đồng"><input className="input" type="number" value={f.originalPrice} onChange={set('originalPrice')} /></Field>
              <div style={{ padding: 14, background: 'var(--navy-50)', borderRadius: 8 }}>
                <div className="xs muted">Giá bán gốc = (Giá nhập + Đóng gói {cat ? money(cat.packagingCost) : '—'}) / 70%, làm tròn lên hàng nghìn</div>
                <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--navy-900)' }}>{sale ? money(sale) : '—'}</div>
                {p?.discount > 0 && <div className="small" style={{ color: 'var(--danger)' }}>Đang KM: {money(p.finalPrice)} ({p.bestPromotion?.name})</div>}
              </div>
              <Field label="Số lượng tối đa mỗi biến thể–màu / đơn" hint="Để trống thì mặc định 5"><input className="input" type="number" min={1} value={f.maxQuantityPerOrder} onChange={set('maxQuantityPerOrder')} /></Field>
            </div>
            <div className="card-footer row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu…' : isNew ? 'Thêm sản phẩm' : 'Lưu thay đổi'}</button>
            </div>
          </div>
          {p && (
            <div className="card">
              <div className="card-header"><h3>Trạng thái</h3>{p.status ? <Badge tone="success">Đang bán</Badge> : <Badge tone="neutral">Ngừng bán</Badge>}</div>
              <div className="card-body stack">
                {!p.status && <div className="small"><span className="muted">Lý do: </span>{p.stopSellingReason}</div>}
                <div className="small muted">{p.variants.length} kích thước · {p.colors.length} màu · tồn {p.totalStock}</div>
                <Link to={`/admin/inventory?product=${p.productId}`} className="btn btn-outline btn-sm"><Icon name="layers" size={16} /> Quản lý biến thể & tồn kho</Link>
                {p.status
                  ? <button type="button" className="btn btn-outline btn-sm" style={{ color: 'var(--danger)' }} onClick={() => setStopping(true)}>Ngừng bán</button>
                  : <button type="button" className="btn btn-success btn-sm" onClick={async () => { await setProductStatus(p.productId, true); toast.success('Đã mở bán lại'); prod.reload(); }}>Mở bán lại</button>}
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
