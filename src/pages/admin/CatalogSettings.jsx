// [TV1] UC17 – Quản lý loại sản phẩm; UC20 – Quản lý phí vận chuyển (34 tỉnh/thành).
import { useRef, useState } from 'react';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Link } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, Field, Badge, Empty, ErrorBox, Modal } from '../../components/ui.jsx';
import { listCategoriesAdmin, listCategoryProductPage, updateCategoryProductStatuses, saveCategory,
  listShipCostsAdmin, updateShipCost } from '../../services/productAdminService.js';
import { useToast } from '../../store/hooks.js';
import { money } from '../../utils/format.js';

const PRODUCT_STATES = [
  { key: 'all', title: 'Tất cả trạng thái', tone: 'neutral' },
  { key: 'selling', title: 'Đang bán', tone: 'success' },
  { key: 'stopped', title: 'Ngừng bán', tone: 'neutral' },
  { key: 'draft', title: 'Bản nháp', tone: 'warning' },
];

function CategoryForm({ category, onSave, onCancel, onBusy }) {
  const [values, setValues] = useState(() => category ?? { categoryName: '', description: '', packagingCost: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (key) => (event) => {
    const value = event.target.value;
    setValues((current) => ({ ...current, [key]: value }));
  };

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const name = values.categoryName.trim();
    if (!name) {
      setError(new Error('Nhập tên loại sản phẩm.'));
      return;
    }
    setBusy(true);
    onBusy(true);
    setError(null);
    try {
      await onSave({
        categoryId: category?.categoryId,
        categoryName: name,
        description: values.description?.trim() || null,
        packagingCost: Number(values.packagingCost),
        status: values.status,
      });
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  const form = <form className={category ? 'stack' : 'card-body stack'} onSubmit={submit}>
      <Field label="Tên loại" required>
        <input className="input" aria-label="Tên loại" required maxLength={100} autoFocus
          value={values.categoryName} onChange={set('categoryName')} disabled={busy} />
      </Field>
      <Field label="Chi phí đóng gói (đồng/sản phẩm)" required>
        <input className="input" type="number" min={0} max={2147483647} step={1} required
          aria-label="Chi phí đóng gói" value={values.packagingCost} onChange={set('packagingCost')} disabled={busy} />
      </Field>
      <Field label="Mô tả">
        <textarea className="textarea" aria-label="Mô tả loại sản phẩm" rows={3} maxLength={1000}
          value={values.description || ''} onChange={set('description')} disabled={busy} />
      </Field>
      {category && <label className="checkbox">
        <input type="checkbox" checked={values.status} disabled={busy} onChange={(event) => {
          const status = event.target.checked;
          setValues((current) => ({ ...current, status }));
        }} /> Đang kinh doanh
      </label>}
      <ErrorBox error={error} />
      <div className="row wrap">
        <button className="btn btn-primary btn-sm" type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu loại'}</button>
        <button className="btn btn-outline btn-sm" type="button" onClick={onCancel} disabled={busy}>Hủy</button>
      </div>
    </form>;

  if (category) {
    return <Modal title="Sửa loại sản phẩm" onClose={() => { if (!busy) onCancel(); }}>{form}</Modal>;
  }

  return <section className="card" aria-labelledby="category-editor-title">
    <div className="card-header"><h3 id="category-editor-title">Thêm loại sản phẩm</h3></div>
    {form}
  </section>;
}

const EMPTY_TAIL = { products: [], nextPage: undefined, loading: false, error: null };

function BulkStatusModal({ count, target, updating, error, onClose, onSubmit }) {
  const [reason, setReason] = useState('');
  return <Modal title="Đổi trạng thái sản phẩm" onClose={() => { if (!updating) onClose(); }}>
    <form className="stack" onSubmit={(event) => { event.preventDefault(); onSubmit(reason.trim()); }}>
      <p className="mb-0">Chuyển {count} sản phẩm sang <strong>{target === 'true' ? 'Đang bán' : 'Ngừng bán'}</strong>.</p>
      {target === 'false' && <Field label="Lý do ngừng bán" required>
        <textarea className="textarea" aria-label="Lý do ngừng bán" value={reason} required maxLength={500}
          disabled={updating} onChange={(event) => setReason(event.target.value)} />
      </Field>}
      <ErrorBox error={error} />
      <div className="row wrap">
        <button type="submit" className="btn btn-primary" disabled={updating || (target === 'false' && !reason.trim())}>
          {updating ? 'Đang lưu…' : 'Xác nhận'}
        </button>
        <button type="button" className="btn btn-outline" disabled={updating} onClick={onClose}>Hủy</button>
      </div>
    </form>
  </Modal>;
}

function CategoryProducts({ category, onEdit, saving }) {
  const { categoryId } = category;
  const toast = useToast();
  const [brand, setBrand] = useState('');
  const [status, setStatus] = useState('all');
  const products = useAsync(() => listCategoryProductPage(categoryId, { brand, status, page: 0 }), [categoryId, brand, status]);
  const [tail, setTail] = useState(EMPTY_TAIL);
  const [selected, setSelected] = useState(() => new Set());
  const [allMatching, setAllMatching] = useState(false);
  const [excluded, setExcluded] = useState(() => new Set());
  const [target, setTarget] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [bulkError, setBulkError] = useState(null);
  const filterVersion = useRef(0);
  const table = useRef(null);

  const data = products.data;
  const visible = [...(data?.products ?? []), ...tail.products];
  const nextPage = tail.nextPage === undefined ? data?.nextPage : tail.nextPage;
  const matchingCount = status === 'all' ? (data?.counts.all ?? 0) - (data?.counts.draft ?? 0)
    : status === 'draft' ? 0 : data?.counts[status] ?? 0;
  const selectedCount = allMatching ? Math.max(0, matchingCount - excluded.size) : selected.size;
  const isSelected = (productId) => allMatching ? !excluded.has(productId) : selected.has(productId);
  const allSelected = matchingCount > 0 && selectedCount === matchingCount;
  const selectionInactive = !selectedCount || products.loading || updating;

  function clearSelection() {
    setSelected(new Set());
    setAllMatching(false);
    setExcluded(new Set());
    setTarget('');
  }

  function resetList() {
    filterVersion.current += 1;
    setTail(EMPTY_TAIL);
    clearSelection();
    if (table.current) table.current.scrollTop = 0;
  }

  function switchFilter(setFilter, value) {
    resetList();
    setFilter(value);
  }

  function toggleProduct(productId) {
    const update = allMatching ? setExcluded : setSelected;
    update((current) => {
      const next = new Set(current);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }

  function toggleAll() {
    if (allSelected) {
      clearSelection();
      return;
    }
    setSelected(new Set());
    setExcluded(new Set());
    setAllMatching(true);
  }

  async function loadMore() {
    if (tail.loading || nextPage == null) return;
    const version = filterVersion.current;
    setTail((current) => ({ ...current, loading: true, error: null }));
    try {
      const page = await listCategoryProductPage(categoryId, { brand, status, page: nextPage });
      if (version !== filterVersion.current) return;
      setTail((current) => ({ products: [...current.products, ...page.products],
        nextPage: page.nextPage, loading: false, error: null }));
    } catch (error) {
      if (version === filterVersion.current) setTail((current) => ({ ...current, error, loading: false }));
    }
  }

  async function applyStatus(reason) {
    if (updating || !selectedCount) return;
    setUpdating(true);
    setBulkError(null);
    try {
      const { updated } = await updateCategoryProductStatuses(categoryId, {
        allMatching,
        productIds: allMatching ? null : [...selected],
        excludedProductIds: allMatching ? [...excluded] : null,
        brand: brand || null,
        filterStatus: status,
        expectedCount: selectedCount,
        status: target === 'true',
        reason: target === 'false' ? reason : null,
      });
      setConfirmOpen(false);
      resetList();
      await products.reload();
      toast.success(updated ? 'Đã đổi trạng thái ' + updated + ' sản phẩm' : 'Các sản phẩm đã có trạng thái được chọn');
    } catch (error) {
      setBulkError(error);
      if (error.status === 409) {
        setConfirmOpen(false);
        resetList();
        await products.reload();
        toast.error(error.message);
      }
    } finally {
      setUpdating(false);
    }
  }

  return <section className="card category-products" aria-labelledby="category-products-title">
    <div className="card-header category-products-header">
      <div className="stack-sm category-products-heading">
        <h2 id="category-products-title">{category.categoryName}</h2>
        {data && <span className="small muted">{data.total} sản phẩm trong loại</span>}
      </div>
      {data && <div className="category-filter-line">
        <select className="select" value={brand} aria-label="Thương hiệu"
          onChange={(event) => switchFilter(setBrand, event.target.value)}>
          <option value="">Tất cả thương hiệu</option>
          {data.brands.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
        </select>
        <select className="select" value={status} aria-label="Lọc trạng thái sản phẩm"
          onChange={(event) => switchFilter(setStatus, event.target.value)}>
          {PRODUCT_STATES.filter(({ key }) => key !== 'draft').map(({ key, title }) => (
            <option key={key} value={key}>{title} ({data.counts[key]})</option>
          ))}
        </select>
      </div>}
      <button type="button" className="btn btn-outline btn-sm category-edit-button" disabled={saving} onClick={onEdit}
        aria-label={'Sửa loại ' + category.categoryName}>Sửa</button>
    </div>
    {products.error && <div className="card-body stack-sm">
      <ErrorBox error={products.error} />
      <button type="button" className="btn btn-outline btn-sm" onClick={products.reload}>Tải lại sản phẩm</button>
    </div>}
    {data && <div className="card-body category-product-controls">
      <div className="category-bulk-toolbar" role="group" aria-label="Đổi trạng thái sản phẩm">
        <span className="small muted category-selection-count" role="status">
          Đã chọn <strong>{selectedCount}</strong>
        </span>
        <div className="category-bulk-actions">
          <select className="select select-sm" aria-label="Trạng thái mới" value={target} disabled={selectionInactive}
            onChange={(event) => setTarget(event.target.value)}>
            <option value="">Đổi trạng thái…</option>
            <option value="true" disabled={!category.status}>Đang bán</option>
            <option value="false">Ngừng bán</option>
          </select>
          <button type="button" className="btn btn-primary btn-sm" disabled={selectionInactive || !target || tail.loading}
            onClick={() => { setBulkError(null); setConfirmOpen(true); }}>Áp dụng</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={selectionInactive} onClick={clearSelection}>Hủy</button>
        </div>
      </div>
    </div>}
    {products.loading ? <Spinner /> : data && <>
      {visible.length === 0 ? <div className="card-body"><Empty title="Không có sản phẩm phù hợp" /></div> :
        <div className="table-wrap category-product-table" tabIndex={0} ref={table} aria-label="Danh sách sản phẩm trong loại">
          <table className="table">
            <thead><tr>
              <th scope="col" className="category-select-cell">
                <input type="checkbox" aria-label="Chọn tất cả sản phẩm trong kết quả lọc"
                  checked={allSelected} disabled={!matchingCount} onChange={toggleAll}
                  ref={(input) => {
                    if (input) input.indeterminate = !allSelected && selectedCount > 0;
                  }} />
              </th>
              <th scope="col">Sản phẩm</th><th scope="col">Thương hiệu</th><th scope="col">Trạng thái</th>
            </tr></thead>
            <tbody>{visible.map((product) => {
              const isDraft = product.expectedImageCount != null;
              const state = isDraft ? PRODUCT_STATES[3] : product.status && category.status ? PRODUCT_STATES[1] : PRODUCT_STATES[2];
              const stoppedByCategory = product.status && !category.status && state.key === 'stopped';
              return <tr key={product.productId}>
                <td className="category-select-cell">
                  <input type="checkbox" aria-label={'Chọn ' + product.productName}
                    checked={!isDraft && isSelected(product.productId)}
                    disabled={isDraft} onChange={() => toggleProduct(product.productId)} />
                </td>
                <td><Link to={'/admin/products/' + encodeURIComponent(product.productId)} className="bold">
                  {product.productName}
                </Link><div className="small muted">{product.productId}</div></td>
                <td>{product.brand || '—'}</td>
                <td><Badge tone={state.tone}>{stoppedByCategory ? 'Ngừng bán theo loại' : state.title}</Badge></td>
              </tr>;
            })}</tbody>
          </table>
        </div>}
      {visible.length > 0 && <div className="card-footer category-load-more">
        <ErrorBox error={tail.error} />
        <div className="row-between wrap">
          <span className="small muted" role="status">Đang hiển thị {visible.length} / {data.counts[status]} sản phẩm</span>
          {nextPage != null && <button type="button" className="btn btn-outline btn-sm" onClick={loadMore} disabled={tail.loading}>
            {tail.loading ? 'Đang tải…' : tail.error ? 'Thử lại' : 'Xem thêm'}
          </button>}
        </div>
      </div>}
    </>}
    {confirmOpen && <BulkStatusModal count={selectedCount} target={target} updating={updating} error={bulkError}
      onClose={() => setConfirmOpen(false)} onSubmit={applyStatus} />}
  </section>;
}

export function CategoriesPage() {
  const categories = useAsync(() => listCategoriesAdmin(), []);
  const toast = useToast();
  const [selectedId, setSelectedId] = useState(null);
  const [editor, setEditor] = useState(null);
  const [saving, setSaving] = useState(false);
  const list = categories.data ?? [];
  const selected = list.find((category) => category.categoryId === selectedId) ?? list[0];

  async function save(values) {
    const saved = await saveCategory(values);
    setSelectedId(saved.categoryId);
    setEditor(null);
    await categories.refresh();
    toast.success('Đã lưu loại sản phẩm');
  }

  return <AdminLayout title="Loại sản phẩm" compactHeading fitViewport actions={
    <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditor('new')} disabled={saving}>
      <Icon name="plus" size={16} /> Thêm loại
    </button>
  }>
    <div className="categories-overview">
      <div className="stack category-list-column">
        <section className="card" aria-labelledby="category-list-title">
          <div className="card-header"><h2 id="category-list-title">Danh sách loại</h2></div>
          {categories.loading ? <Spinner /> : categories.error ? <div className="card-body stack-sm">
            <ErrorBox error={categories.error} />
            <button type="button" className="btn btn-outline btn-sm" onClick={categories.reload}>Tải lại danh sách</button>
          </div> : list.length ? <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">Tên loại</th><th scope="col" className="category-packaging">Đóng gói</th></tr></thead>
              <tbody>{list.map((category) => {
                const active = category.categoryId === selected?.categoryId;
                return <tr key={category.categoryId} className={'category-select-row' + (active ? ' category-row-selected' : '')}
                  onClick={() => { if (!saving && !active) { setSelectedId(category.categoryId); setEditor(null); } }}>
                  <td>
                    <div className="category-row-heading">
                      <button type="button" className="category-row-name" aria-pressed={active} disabled={saving}>
                        {category.categoryName}
                      </button>
                      <Badge tone={category.status ? 'success' : 'neutral'}>
                        {category.status ? 'Đang kinh doanh' : 'Ngừng kinh doanh'}
                      </Badge>
                    </div>
                    {category.description && <div className="small muted category-description">{category.description}</div>}
                  </td>
                  <td className="category-packaging">{money(category.packagingCost)}</td>
                </tr>;
              })}</tbody>
            </table>
          </div> : <div className="card-body"><Empty title="Chưa có loại sản phẩm" /></div>}
        </section>
        {editor === 'new' && <CategoryForm
          onSave={save} onCancel={() => setEditor(null)} onBusy={setSaving} />}
      </div>
      {selected ? <CategoryProducts key={selected.categoryId + ':' + selected.status} category={selected}
        saving={saving} onEdit={() => setEditor(selected.categoryId)} /> :
        <section className="card card-body"><Empty title="Chọn loại sản phẩm" /></section>}
    </div>
    {editor != null && editor !== 'new' && selected?.categoryId === editor &&
      <CategoryForm key={editor} category={selected} onSave={save}
        onCancel={() => setEditor(null)} onBusy={setSaving} />}
  </AdminLayout>;
}

export function ShipCostsPage() {
  const { data, loading, reload } = useAsync(() => listShipCostsAdmin(), []);
  const toast = useToast();
  const [edits, setEdits] = useState({});
  const [kw, setKw] = useState('');
  const list = (data || []).filter((s) => s.city.toLowerCase().includes(kw.toLowerCase()));
  return (
    <AdminLayout title="Phí vận chuyển" compactHeading>
      <div className="alert alert-info mb-16"><Icon name="info" size={18} /> Mã tỉnh/thành là PROVINCE_ID của Viettel Post. Tỉnh/thành không có trong bảng thì không giao. Phí ship chiều về khi giao thất bại hoặc trả hàng do LAVEN chịu.</div>
      <div className="card">
        <div className="toolbar"><input className="input" placeholder="Tìm tỉnh/thành…" value={kw} onChange={(e) => setKw(e.target.value)} /><span className="muted small" style={{ marginLeft: 'auto' }}>{data?.length ?? 0} tỉnh/thành</span></div>
        {loading ? <Spinner /> : (
          <table className="table">
            <thead><tr><th>Tỉnh/Thành phố</th><th>Phí vận chuyển (đồng)</th></tr></thead>
            <tbody>
              {list.map((s) => {
                const draft = edits[s.shipCostId];
                const fee = Number(draft);
                const canSave = draft?.trim() && Number.isInteger(fee) && fee >= 0 && fee <= 2147483647 && fee !== s.priceShip;
                return (
                <tr key={s.shipCostId}>
                  <td className="bold">{s.city}</td>
                  <td>
                    <div className="inventory-row-stock">
                      <input className="input input-sm" type="number" min={0} max={2147483647} step={1} aria-label={`Phí vận chuyển ${s.city}`}
                        value={draft ?? s.priceShip} onChange={(e) => setEdits((values) => ({ ...values, [s.shipCostId]: e.target.value }))} />
                      <button type="button" className="btn btn-primary btn-sm inventory-row-button" disabled={!canSave}
                        onClick={async () => { try { await updateShipCost(s.shipCostId, fee); toast.success(`Đã cập nhật phí ${s.city}`); setEdits((values) => ({ ...values, [s.shipCostId]: undefined })); reload(); } catch (e) { toast.error(e.message); } }}>Lưu</button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </AdminLayout>
  );
}
