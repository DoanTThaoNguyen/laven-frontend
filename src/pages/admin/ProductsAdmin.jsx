// [TV1] UC18 – Quản lý sản phẩm và hình ảnh (thêm, sửa, ngừng bán – không xóa).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, navigate, buildQuery } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, Empty, Field, ProductImage, Badge, ErrorBox } from '../../components/ui.jsx';
import { listProductsAdmin, getProductAdmin, saveProduct, listCategoriesAdmin,
  getStaffProductImages, patchStaffProduct } from '../../services/productAdminService.js';
import ProductImportDialog from './ProductImportDialog.jsx';
import ProductSaleStatus from './ProductSaleStatus.jsx';
import ProductPhotoFields, { persistProductPhotos, photosHaveChanges } from './ProductPhotoFields.jsx';
import InventoryPanel from './InventoryPage.jsx';
import { useToast } from '../../store/hooks.js';

export function AdminProductsPage({ query }) {
  const { keyword = '', product: selectedId = '', ...f } = query;
  const [kw, setKw] = useState(keyword);
  const [importOpen, setImportOpen] = useState(false);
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
    <AdminLayout title="Sản phẩm" compactHeading actions={<div className="row wrap">
      <button type="button" className="btn btn-outline btn-sm" onClick={() => setImportOpen(true)}>Nhập nhanh sản phẩm</button>
      <Link to="/admin/products/new" className="btn btn-primary btn-sm"><Icon name="plus" size={16} /> Thêm sản phẩm</Link>
    </div>}>
      {importOpen && <ProductImportDialog categories={cats.data ?? []} onImported={refresh} onClose={() => setImportOpen(false)} />}
      <div className="product-admin-split">
      <section className="card" aria-label="Danh sách sản phẩm">
        <div className="toolbar">
          <input type="search" className="input" style={{ width: 'min(100%, 300px)' }} aria-label="Tìm sản phẩm"
            placeholder="Tên, thương hiệu hoặc mã sản phẩm" value={kw} onChange={(event) => setKw(event.target.value)} />
          <select className="select" aria-label="Loại sản phẩm" value={f.category || ''} onChange={(e) => set({ category: e.target.value })}>
            <option value="">Mọi loại</option>{cats.data?.map((c) => <option key={c.categoryId} value={c.categoryId}>{c.categoryName}</option>)}
          </select>
          <select className="select" aria-label="Trạng thái sản phẩm" value={f.status || ''} onChange={(e) => set({ status: e.target.value })}>
            <option value="">Mọi trạng thái</option><option value="on">Đang bán</option><option value="low-stock">Cảnh báo tồn kho</option><option value="today">Ngày hôm nay</option><option value="off">Ngừng bán</option>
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

const EMPTY = { productName: '', categoryId: '', brand: '', origin: '', material: '', description: '', waterResistance: '', wheel: '', zipper: '', warranty: '', maxQuantityPerOrder: 5, status: true, stopSellingReason: '' };

function normalizeProduct(fields) {
  return {
    ...Object.fromEntries(Object.keys(EMPTY).filter((key) => !['status', 'maxQuantityPerOrder', 'stopSellingReason'].includes(key))
      .map((key) => [key, fields[key]?.trim() || null])),
    maxQuantityPerOrder: Number(fields.maxQuantityPerOrder || 5),
    status: fields.status !== false,
    stopSellingReason: fields.status === false ? fields.stopSellingReason?.trim() || null : null,
  };
}

export function AdminProductFormPage({ params }) {
  const isNew = !params.id;
  const toast = useToast();
  const cats = useAsync(() => listCategoriesAdmin(), []);
  const prod = useAsync(() => (isNew ? Promise.resolve(null) : getProductAdmin(params.id)), [params.id]);
  const existingPhotos = useAsync(() => (isNew ? Promise.resolve([]) : getStaffProductImages(params.id)), [params.id]);
  const [f, setF] = useState(EMPTY);
  const [savedFields, setSavedFields] = useState(null);
  const [savedProductId, setSavedProductId] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [coverKey, setCoverKey] = useState(null);
  const [savedCoverId, setSavedCoverId] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(null);
  const [photoError, setPhotoError] = useState('');
  const p = prod.data;

  useEffect(() => {
    setF(EMPTY);
    setSavedFields(null);
    setSavedProductId(null);
    setPhotos([]);
    setCoverKey(null);
    setSavedCoverId(null);
    setError(null);
    setPhotoError('');
  }, [params.id]);

  useEffect(() => {
    if (!p || p.productId !== params.id) return;
    const fields = Object.fromEntries(Object.keys(EMPTY).map((key) => [key, p[key] ?? EMPTY[key]]));
    setF(fields);
    setSavedFields(normalizeProduct(fields));
    setSavedProductId(p.productId);
    setCoverKey(p.coverImageId ?? null);
    setSavedCoverId(p.coverImageId ?? null);
  }, [p, params.id]);

  useEffect(() => {
    if (!existingPhotos.data) return;
    setPhotos(existingPhotos.data.filter((photo) => !photo.variantId).map((photo) => ({
      key: photo.productImageId, imageId: photo.productImageId, imageUrl: photo.imageUrl,
    })));
  }, [existingPhotos.data]);

  if (prod.error) return <AdminLayout title="Sản phẩm"><ErrorBox error={prod.error} /></AdminLayout>;
  if (prod.loading || (!isNew && (!p || p.productId !== params.id))) return <AdminLayout title="Sản phẩm"><Spinner /></AdminLayout>;

  const set = (key) => (event) => {
    const { value } = event.target;
    setF((current) => ({ ...current, [key]: value }));
  };
  const cat = cats.data?.find((category) => category.categoryId === f.categoryId);
  const displayName = cat && f.brand.trim() && f.productName.trim()
    ? [cat.categoryName, f.brand.trim(), f.productName.trim()].join(' ') : '—';
  const inventoryUrl = savedProductId ? '/admin/products' + buildQuery({ product: savedProductId }) : null;
  const fields = normalizeProduct(f);
  const changes = Object.fromEntries(Object.entries(fields).filter(([key, value]) => value !== savedFields?.[key]));
  const hasPhotoChanges = !existingPhotos.loading && !existingPhotos.error && photosHaveChanges(photos, coverKey, savedCoverId);
  const requireReason = !fields.status && (!savedFields || savedFields.status || 'stopSellingReason' in changes);

  async function submit(event) {
    event.preventDefault();
    if (busy || (requireReason && !fields.stopSellingReason)) return;
    setError(null);
    setPhotoError('');
    setBusy('Đang lưu sản phẩm…');
    let productId = savedProductId;
    try {
      if (!productId) {
        const saved = await saveProduct(fields);
        productId = saved.productId;
        setSavedProductId(productId);
        setSavedFields(fields);
      } else if (Object.keys(changes).length > 0) {
        await patchStaffProduct(productId, changes);
        setSavedFields(fields);
      }
      if (hasPhotoChanges) {
        setBusy('Đang lưu ảnh…');
        const failure = await persistProductPhotos(productId, photos, coverKey, savedCoverId, setPhotos, setSavedCoverId);
        if (failure) {
          setPhotoError('Thông tin sản phẩm đã lưu. ' + failure);
          return;
        }
      }
      toast.success('Đã lưu sản phẩm');
      if (isNew) navigate('/admin/products' + buildQuery({ product: productId }));
    } catch (error) {
      setError(error);
    } finally {
      setBusy('');
    }
  }
  return (
    <AdminLayout title={isNew ? 'Thêm sản phẩm' : [savedFields?.brand ?? p.brand, savedFields?.productName ?? p.productName].join(' ')}
      headingDetail={inventoryUrl && <Link to={inventoryUrl} className="btn btn-outline btn-sm"><Icon name="layers" size={16} /> Quản lý biến thể &amp; tồn kho</Link>}
      actions={<Link to="/admin/products" className="btn btn-outline btn-sm"><Icon name="chevronLeft" size={16} /> Danh sách</Link>}>
      <form onSubmit={submit} className="grid-2 product-form-grid">
        <div className="stack" style={{ gap: 16 }}>
          <fieldset className="stack draft-fieldset" disabled={!!busy}>
          <div className="card">
            <div className="card-header"><h3>Thông tin cơ bản</h3></div>
            <div className="card-body form-grid">
              {savedProductId && <Field label="ID sản phẩm" className="full"><input className="input mono" value={savedProductId} readOnly /></Field>}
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

        <div className="stack product-form-side">
          <section className="card">
            <div className="card-header"><h3>Giới hạn mua</h3></div>
            <fieldset className="card-body draft-fieldset" disabled={!!busy}>
              <Field label="Số lượng tối đa mỗi biến thể–màu / đơn" hint="Để trống thì mặc định 5">
                <input className="input" type="number" min={1} value={f.maxQuantityPerOrder} onChange={set('maxQuantityPerOrder')} />
              </Field>
            </fieldset>
          </section>
          <section className="card">
            <div className="card-header"><h3>Ảnh dùng chung</h3></div>
            <div className="card-body stack-sm">
              {existingPhotos.loading ? <Spinner /> : existingPhotos.error ? <>
                <ErrorBox error={existingPhotos.error} />
                <button type="button" className="btn btn-outline btn-sm" onClick={existingPhotos.reload}>Tải lại ảnh</button>
              </> : <>
                <ProductPhotoFields photos={photos} onChange={setPhotos} coverKey={coverKey} onCover={setCoverKey}
                  onError={setPhotoError} disabled={!!busy} label="Chọn ảnh dùng chung" />
                {!photos.length && <p className="small muted mb-0">Ảnh tùy chọn.</p>}
              </>}
              {photoError && <p className="small" role="alert">{photoError}</p>}
            </div>
          </section>
          <section className="card">
            <div className="card-header"><h3>Trạng thái</h3></div>
            <fieldset className="card-body stack-sm draft-fieldset" disabled={!!busy}>
              <ProductSaleStatus name="product-sale-status" status={f.status}
                onChange={(status) => setF((current) => ({ ...current, status }))} />
              {!f.status && <Field label="Lý do ngừng bán" required={requireReason}>
                <textarea className="textarea" aria-label="Lý do ngừng bán" required={requireReason} maxLength={500}
                  value={f.stopSellingReason} onChange={set('stopSellingReason')} />
              </Field>}
            </fieldset>
          </section>
          <ErrorBox error={error} />
          <div className="row wrap" style={{ justifyContent: 'flex-end' }}>
            <span className="small muted" role="status">{busy}</span>
            <button type="submit" className="btn btn-primary"
              disabled={!!busy || (savedFields && !Object.keys(changes).length && !hasPhotoChanges)}>
              {isNew && !savedProductId ? 'Lưu sản phẩm' : 'Lưu thay đổi'}
            </button>
          </div>
        </div>
      </form>
    </AdminLayout>
  );
}
