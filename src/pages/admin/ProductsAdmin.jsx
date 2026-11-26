// [TV1] UC18 – Quản lý sản phẩm và hình ảnh (thêm, sửa, ngừng bán – không xóa).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, navigate, buildQuery } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, Empty, Field, ReasonModal, ProductImage, Badge, ErrorBox } from '../../components/ui.jsx';
import { listProductsAdmin, getProductAdmin, saveProduct, setProductStatus, listCategoriesAdmin,
  createProductDraft, getStaffProductImages, getStaffProductStocks } from '../../services/productAdminService.js';
import InventoryImages from './InventoryImages.jsx';
import InventoryPanel from './InventoryPage.jsx';
import { USE_MOCK } from '../../api/http.js';
import { useToast } from '../../store/hooks.js';

export function AdminProductsPage({ query }) {
  const { keyword = '', product: selectedId = '', ...f } = query;
  const [kw, setKw] = useState(keyword);
  const listRef = useRef(null);
  const selectedRef = useRef(null);
  const initialSelection = useRef(selectedId);
  useEffect(() => { setKw(keyword); }, [keyword]);
  const set = (p, options) => navigate('/admin/products' + buildQuery({ ...f, keyword: kw.trim(), product: selectedId, ...p }), options);
  const { data, loading, error, refresh } = useAsync(() => listProductsAdmin(f), [JSON.stringify(f)]);
  const cats = useAsync(() => listCategoriesAdmin(), []);
  const term = kw.trim().toLocaleLowerCase('vi');
  const matches = (data ?? []).filter((product) => !term
    || `${product.brand ?? ''} ${product.productName ?? ''}`.toLocaleLowerCase('vi').includes(term)
    || product.productId?.toLowerCase().includes(term));
  useLayoutEffect(() => {
    const list = listRef.current;
    const selected = selectedRef.current;
    if (!initialSelection.current || initialSelection.current !== selectedId || !list || !selected) return;
    list.scrollTop += selected.getBoundingClientRect().top - list.getBoundingClientRect().top;
    initialSelection.current = '';
  }, [data, loading, selectedId, term]);
  return (
    <AdminLayout title="Sản phẩm" actions={<Link to="/admin/products/new" className="btn btn-primary btn-sm"><Icon name="plus" size={16} /> Thêm sản phẩm</Link>}>
      <div className="product-admin-split">
      <section className="card" aria-label="Danh sách sản phẩm">
        <div className="toolbar">
          <input type="search" className="input" style={{ width: 'min(100%, 300px)' }} aria-label="Tìm sản phẩm"
            placeholder="Tên, thương hiệu hoặc mã sản phẩm" value={kw} onChange={(event) => setKw(event.target.value)} />
          <select className="select" aria-label="Loại sản phẩm" value={f.category || ''} onChange={(e) => set({ category: e.target.value })}>
            <option value="">Mọi loại</option>{cats.data?.map((c) => <option key={c.categoryId} value={c.categoryId}>{c.categoryName}</option>)}
          </select>
          <select className="select" aria-label="Trạng thái sản phẩm" value={f.status || ''} onChange={(e) => set({ status: e.target.value })}>
            <option value="">Mọi trạng thái</option><option value="on">Đang bán</option><option value="low-stock">Cảnh báo tồn kho</option><option value="draft">Bản nháp</option><option value="off">Ngừng bán</option>
          </select>
          <span className="muted small" style={{ marginLeft: 'auto' }} role="status">{loading ? 'Đang tải sản phẩm…' : `${matches.length} sản phẩm`}</span>
        </div>
        {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : !matches.length ? <Empty title={term ? 'Không tìm thấy sản phẩm phù hợp' : 'Không có sản phẩm'} /> : (
          <div className="product-admin-list chat-list" ref={listRef}>
            {matches.map((p) => (
              <button type="button" key={p.productId} ref={p.productId === selectedId ? selectedRef : null}
                className={`chat-list-item${p.productId === selectedId ? ' active' : ''}`} aria-pressed={p.productId === selectedId}
                onClick={() => {
                  initialSelection.current = '';
                  set({ product: p.productId }, { preserveScroll: true });
                }}>
                <span className="thumb"><ProductImage product={p} /></span>
                <span className="stack-sm flex-1" style={{ gap: 3 }}>
                  <strong className="small">{p.brand} {p.productName}</strong>
                  <span className="row wrap product-admin-meta"><span className="xs muted">{p.categoryName}</span>
                    {f.status === 'low-stock' ? <Badge tone="warning">Cảnh báo tồn kho</Badge>
                      : p.status ? <Badge tone="success">Đang bán</Badge> : <Badge tone="neutral">{p.expectedImageCount != null ? 'Bản nháp' : 'Ngừng bán'}</Badge>}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
      {selectedId ? <InventoryPanel key={selectedId} productId={selectedId} onProductChanged={refresh} />
        : <div className="card"><Empty icon="layers" title="Chọn một sản phẩm">Xem biến thể và cập nhật tồn kho theo kích thước–màu.</Empty></div>}
      </div>
    </AdminLayout>
  );
}

const EMPTY = { productName: '', categoryId: '', brand: '', origin: '', material: '', description: '', waterResistance: '', wheel: '', zipper: '', warranty: '', maxQuantityPerOrder: 5 };

function ProductSharedImages({ product }) {
  const { productId } = product;
  const photos = useAsync(() => getStaffProductImages(productId), [productId]);
  const stocks = useAsync(() => getStaffProductStocks(productId), [productId]);
  const [open, setOpen] = useState(false);
  const images = photos.data ?? [];
  const shared = images.filter(({ variantId }) => !variantId);
  const colors = [...new Map((stocks.data ?? []).map(({ color }) => [color.colorId, color])).values()];

  return <section className="card">
    <div className="card-body row-between wrap">
      <div><h3 className="mb-0">Ảnh dùng chung</h3><p className="small muted mb-0">Ảnh cho toàn sản phẩm hoặc dùng chung theo màu.</p></div>
      <div className="row wrap">
        {shared[0] && <img className="inventory-photo-sm" src={shared[0].imageUrl} alt="Ảnh dùng chung của sản phẩm" />}
        <button type="button" className="btn btn-outline btn-sm" disabled={photos.loading || !!photos.error} onClick={() => setOpen(true)}>
          Quản lý ảnh <span className="muted">({shared.length})</span>
        </button>
      </div>
    </div>
    {photos.error && <div className="card-body"><ErrorBox error={photos.error} /><button type="button" className="btn btn-outline btn-sm" onClick={photos.reload}>Tải lại ảnh</button></div>}
    {open && <InventoryImages product={product} target={{ label: 'Ảnh dùng chung' }} colors={colors}
      images={images} onReload={photos.reload} onClose={() => setOpen(false)} />}
  </section>;
}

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
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const details = { ...f, maxQuantityPerOrder: Number(f.maxQuantityPerOrder || 5) };
      if (isNew) {
        const { categoryId, ...data } = details;
        const saved = USE_MOCK
          ? await createProductDraft({ requestId, variants: [], imageCount: 0, product: { ...data, category: { categoryId } } })
          : await saveProduct(details);
        toast.success(USE_MOCK ? 'Đã lưu bản nháp' : 'Đã lưu sản phẩm');
        navigate('/admin/products' + buildQuery({ product: saved.productId }));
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
              {p && <Field label="ID sản phẩm" className="full"><input className="input mono" value={p.productId} readOnly /></Field>}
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
            <div className="card-header"><h3>Giới hạn mua</h3></div>
            <fieldset className="card-body stack draft-fieldset" style={{ gap: 14 }} disabled={busy}>
              <Field label="Số lượng tối đa mỗi biến thể–màu / đơn" hint="Để trống thì mặc định 5"><input className="input" type="number" min={1} value={f.maxQuantityPerOrder} onChange={set('maxQuantityPerOrder')} /></Field>
            </fieldset>
            <div className="card-footer row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu…' : isNew ? 'Lưu và thêm biến thể' : 'Lưu thay đổi'}</button>
            </div>
          </div>
          {p && <ProductSharedImages key={p.productId} product={p} />}
          {p && (
            <div className="card">
              <div className="card-header"><h3>Trạng thái</h3>{p.status ? <Badge tone="success">Đang bán</Badge> : <Badge tone="neutral">{draft ? 'Bản nháp' : 'Ngừng bán'}</Badge>}</div>
              <div className="card-body stack">
                {!p.status && !draft && <div className="small"><span className="muted">Lý do: </span>{p.stopSellingReason}</div>}
                {p.variants && p.colors && <div className="small muted">{p.variants.length} kích thước · {p.colors.length} màu · tồn {p.totalStock}</div>}
                <Link to={`/admin/products?product=${p.productId}`} className="btn btn-outline btn-sm"><Icon name="layers" size={16} /> Quản lý biến thể & tồn kho</Link>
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
