// [TV1] UC18 – Quản lý sản phẩm và hình ảnh (thêm, sửa, ngừng bán – không xóa).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, navigate, buildQuery, useLocation } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, Empty, Field, ProductImage, Badge, ErrorBox } from '../../components/ui.jsx';
import { listProductsAdminPage, getProductAdmin, saveProduct, listCategoriesAdmin,
  getStaffProductImages, patchStaffProduct } from '../../services/productAdminService.js';
import { adminReturnTo, adminReturnLabel } from '../../utils/adminNavigation.js';
import ProductImportDialog from './ProductImportDialog.jsx';
import ProductSaleStatus from './ProductSaleStatus.jsx';
import ProductPhotoFields, { persistProductPhotos, photosHaveChanges } from './ProductPhotoFields.jsx';
import InventoryPanel from './InventoryPage.jsx';
import { useToast } from '../../store/hooks.js';

function usePagedProducts(keyword, category, status, enabled = true) {
  const [state, setState] = useState({ pages: [], loading: true, error: null, moreError: null });
  const generation = useRef(0);
  const fetchPage = useCallback((page) => listProductsAdminPage({ keyword, category, status, page }),
    [keyword, category, status]);

  const readPages = useCallback(async (count = 1) => {
    const request = ++generation.current;
    setState((current) => ({ ...current, loading: true, error: null, moreError: null }));
    try {
      const first = await fetchPage(0);
      if (request !== generation.current) return;
      const pageCount = Math.min(count, Math.ceil(first.total / 10));
      const rest = await Promise.all(Array.from({ length: Math.max(0, pageCount - 1) }, (_, i) => fetchPage(i + 1)));
      if (request === generation.current) setState({ pages: [first, ...rest], loading: false, error: null, moreError: null });
    } catch (error) {
      if (request === generation.current) setState((current) => ({ ...current, loading: false, error }));
    }
  }, [fetchPage]);

  useLayoutEffect(() => {
    setState({ pages: [], loading: true, error: null, moreError: null });
    if (!enabled) return;
    const timer = setTimeout(() => { void readPages(); }, 0);
    return () => {
      clearTimeout(timer);
      generation.current += 1;
    };
  }, [readPages, enabled]);

  const nextPage = state.pages.at(-1)?.nextPage;
  const total = state.pages[0]?.total ?? 0;
  const products = [...new Map(state.pages.flatMap((page) => page.products).map((product) => [product.productId, product])).values()];

  async function loadMore() {
    if (state.loading || nextPage == null) return;
    const request = ++generation.current;
    setState((current) => ({ ...current, loading: true, moreError: null }));
    try {
      const page = await fetchPage(nextPage);
      if (request === generation.current) setState((current) => ({ ...current, loading: false, pages: [...current.pages, page] }));
    } catch (moreError) {
      if (request === generation.current) setState((current) => ({ ...current, loading: false, moreError }));
    }
  }

  const refreshCurrent = useRef(null);
  useLayoutEffect(() => {
    refreshCurrent.current = () => readPages(state.pages.length);
    return () => { refreshCurrent.current = null; };
  }, [readPages, state.pages.length]);
  const refresh = useCallback(() => refreshCurrent.current?.(), []);

  return { ...state, products, total, nextPage, loadMore, refresh };
}

export function AdminProductsPage({ query }) {
  const { keyword = '', product: selectedId = '' } = query;
  const cats = useAsync(() => listCategoriesAdmin(), []);
  const defaultFilters = !('category' in query) && !('status' in query) && !keyword && !selectedId;
  const categories = (cats.data ?? []).filter((category) => category.status).sort((a, b) =>
    Number(b.categoryName.trim().toLowerCase() === 'balo') - Number(a.categoryName.trim().toLowerCase() === 'balo'));
  const requestedCategory = query.category ?? (defaultFilters ? categories[0]?.categoryId ?? '' : '');
  const category = cats.data && !categories.some((item) => item.categoryId === requestedCategory) ? '' : requestedCategory;
  useEffect(() => {
    if (cats.data && query.category && query.category !== category) {
      navigate('/admin/products?' + new URLSearchParams({ ...query, category: '' }), { preserveScroll: true });
    }
  }, [cats.data, query.category, category]);
  const status = query.status ?? (defaultFilters ? 'on' : '');
  const [kw, setKw] = useState(keyword);
  const [term, setTerm] = useState(keyword.trim());
  const [importOpen, setImportOpen] = useState(false);
  const listRef = useRef(null);
  const selectedRef = useRef(null);
  const initialSelection = useRef(selectedId);
  useEffect(() => { setKw(keyword); }, [keyword]);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(kw.trim()), 220);
    return () => clearTimeout(timer);
  }, [kw]);
  useLayoutEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [term, category, status]);

  const set = (p) => navigate('/admin/products?' + new URLSearchParams({ category, status, keyword: kw.trim(), product: selectedId, ...p }),
    { preserveScroll: true });
  const { products, total, loading, error, nextPage, moreError, loadMore, refresh } = usePagedProducts(term, category, status, !cats.loading && !cats.error);
  useLayoutEffect(() => {
    const list = listRef.current;
    const selected = selectedRef.current;
    if (!initialSelection.current || initialSelection.current !== selectedId || !list || !selected) return;
    list.scrollTop += selected.getBoundingClientRect().top - list.getBoundingClientRect().top;
    initialSelection.current = '';
  }, [products, selectedId]);

  const currentUrl = '/admin/products' + buildQuery({ category, status, keyword: kw.trim(), product: selectedId });
  return (
    <AdminLayout title="Sản phẩm" compactHeading fitViewport
      backTo={query.returnTo ? adminReturnTo(query.returnTo, "/admin/products") : undefined}
      breadcrumbs={query.returnTo ? [{ label: adminReturnLabel(adminReturnTo(query.returnTo, "/admin/products")), to: adminReturnTo(query.returnTo, "/admin/products") }, { label: "Sản phẩm" }] : undefined} actions={<div className="row wrap">
      <button type="button" className="btn btn-outline btn-sm" onClick={() => setImportOpen(true)}>Nhập nhanh sản phẩm</button>
      <Link to={'/admin/products/new' + buildQuery({ returnTo: currentUrl })} className="btn btn-primary btn-sm"><Icon name="plus" size={16} /> Thêm sản phẩm</Link>
    </div>}>
      {importOpen && <ProductImportDialog categories={cats.data ?? []} onImported={refresh} onClose={() => setImportOpen(false)} />}
      <div className="product-admin-split">
        <section className="card product-admin-catalog" aria-label="Danh sách sản phẩm">
          <div className="toolbar">
            <input type="search" className="input" aria-label="Tìm sản phẩm"
              placeholder="Tên, thương hiệu hoặc mã sản phẩm" value={kw} onChange={(event) => setKw(event.target.value)} />
            <select className="select" aria-label="Loại sản phẩm" value={category} onChange={(event) => set({ category: event.target.value })}>
              {categories.map((c) => <option key={c.categoryId} value={c.categoryId}>{c.categoryName}</option>)}<option value="">Mọi loại</option>
            </select>
            <select className="select" aria-label="Trạng thái sản phẩm" value={status} onChange={(event) => {
              const value = event.target.value;
              set(['coming-soon', 'on'].includes(value) ? { status: value, product: '' } : { status: value });
            }}>
              <option value="on">Đang bán</option><option value="coming-soon">Sắp ra mắt</option><option value="low-stock">Cảnh báo tồn kho</option><option value="today">Ngày hôm nay</option><option value="off">Ngừng bán</option><option value="">Mọi trạng thái</option>
            </select>
          </div>
          <div className="product-admin-list chat-list" ref={listRef} tabIndex={0} aria-label="Danh sách kết quả">
            {cats.error ? <><ErrorBox error={cats.error} /><button type="button" className="btn btn-outline btn-sm" onClick={cats.reload}>Tải lại loại</button></>
              : error ? <><ErrorBox error={error} /><button type="button" className="btn btn-outline btn-sm" onClick={refresh}>Tải lại</button></>
              : loading && !products.length ? <Spinner />
              : !products.length ? <Empty title={term ? 'Không tìm thấy sản phẩm phù hợp' : 'Không có sản phẩm'} />
              : products.map((p) => (
                <button type="button" key={p.productId} ref={p.productId === selectedId ? selectedRef : null}
                  className={`chat-list-item${p.productId === selectedId ? ' active' : ''}`} aria-pressed={p.productId === selectedId}
                  onClick={() => {
                    initialSelection.current = '';
                    set({ product: p.productId });
                  }}>
                  <span className="thumb"><ProductImage product={p} /></span>
                  <span className="stack-sm flex-1" style={{ gap: 3 }}>
                    <strong className="small">{p.brand} {p.productName}</strong>
                    <span className="row wrap product-admin-meta"><span className="xs muted">{p.categoryName}</span>
                      {p.status && p.categoryStatus === false ? <Badge tone="neutral">Ngừng bán theo loại</Badge>
                        : p.comingSoon ? <Badge tone="info">Sắp ra mắt</Badge>
                        : status === 'low-stock' ? <Badge tone="warning">Cảnh báo tồn kho</Badge>
                          : p.status ? <Badge tone="success">Đang bán</Badge> : <Badge tone="neutral">Ngừng bán</Badge>}
                    </span>
                  </span>
                </button>
              ))}
          </div>
          {(products.length > 0 || moreError) && <div className="card-footer product-admin-pagination">
            <ErrorBox error={moreError} />
            <div className="product-admin-pagination-row">
              <span className="small muted" role="status" aria-label="Số sản phẩm đã tải trên tổng số">
                {products.length}/{total}
              </span>
              {nextPage != null && <button type="button" className="btn btn-outline btn-sm" onClick={loadMore} disabled={loading}>
                {loading ? 'Đang tải…' : moreError ? 'Thử lại' : 'Xem thêm'}
              </button>}
            </div>
          </div>}
        </section>
        <div className="product-admin-detail" key={selectedId} tabIndex={selectedId ? 0 : undefined} aria-label="Chi tiết và tồn kho">
          {selectedId ? <InventoryPanel returnTo={currentUrl} productId={selectedId} onProductChanged={refresh} />
            : <div className="card"><Empty icon="layers" title="Chọn một sản phẩm">Xem biến thể và cập nhật tồn kho theo kích thước–màu.</Empty></div>}
        </div>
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
  const { query } = useLocation();
  const backTo = adminReturnTo(query.returnTo, '/admin/products');
  const backLabel = adminReturnLabel(backTo);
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

  if (prod.error) return <AdminLayout title="Sản phẩm" backTo={backTo} backLabel={"Quay lại " + backLabel}><ErrorBox error={prod.error} /></AdminLayout>;
  if (prod.loading || (!isNew && (!p || p.productId !== params.id))) return <AdminLayout title="Sản phẩm" backTo={backTo} backLabel={"Quay lại " + backLabel}><Spinner /></AdminLayout>;

  const set = (key) => (event) => {
    const { value } = event.target;
    setF((current) => ({ ...current, [key]: value }));
  };
  const cat = cats.data?.find((category) => category.categoryId === f.categoryId);
  const displayName = cat && f.brand.trim() && f.productName.trim()
    ? [cat.categoryName, f.brand.trim(), f.productName.trim()].join(' ') : '—';
  const inventoryUrl = savedProductId ? '/admin/products' + buildQuery({
    product: savedProductId,
    category: savedFields?.categoryId ?? p?.categoryId,
    status: savedFields?.status === false ? 'off' : isNew || p?.comingSoon ? 'coming-soon' : 'on',
    returnTo: backTo,
  }) : null;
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
      if (isNew) navigate('/admin/products' + buildQuery({
        product: productId, category: fields.categoryId, status: fields.status ? 'coming-soon' : 'off', returnTo: backTo,
      }));
    } catch (error) {
      setError(error);
    } finally {
      setBusy('');
    }
  }
  return (
    <AdminLayout title={isNew ? 'Thêm sản phẩm' : [savedFields?.brand ?? p.brand, savedFields?.productName ?? p.productName].join(' ')}
      headingDetail={inventoryUrl && <Link to={inventoryUrl} className="btn btn-outline btn-sm"><Icon name="layers" size={16} /> Quản lý biến thể &amp; tồn kho</Link>}
      backTo={backTo} backLabel={"Quay lại " + backLabel}
      breadcrumbs={[{ label: backLabel, to: backTo }, { label: isNew ? "Thêm sản phẩm" : "Sửa sản phẩm" }]}>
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
                  onError={setPhotoError} disabled={!!busy} label="Chọn ảnh dùng chung" visibleLimit={4} />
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
