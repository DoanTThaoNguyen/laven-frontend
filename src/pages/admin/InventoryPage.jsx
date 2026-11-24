// [TV1] UC19 – Quản lý biến thể (kích thước), màu sắc, tồn kho theo biến thể–màu.
import { useEffect, useState } from 'react';
import { navigate, buildQuery, Link } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, Empty, Field, Modal, ProductImage, ErrorBox, Badge } from '../../components/ui.jsx';
import { listProductsAdmin, getProductAdmin, saveVariant, setStock, listColors, createColor,
  getStaffProductVariants, getStaffProductStocks, getStaffProductImages, publishProductDraft } from '../../services/productAdminService.js';
import { useToast } from '../../store/hooks.js';
import InventoryImages from './InventoryImages.jsx';

function PhotoAction({ photos, label, onClick, disabled }) {
  return <div className="row wrap">
    {photos[0] && <img className="inventory-photo-sm" src={photos[0].imageUrl} alt="" />}
    <button type="button" className="btn btn-outline btn-sm" disabled={disabled}
      aria-label={`Quản lý ảnh · ${label} · ${photos.length} ảnh`} onClick={onClick}>
      Quản lý ảnh <span className="muted">({photos.length})</span>
    </button>
  </div>;
}

function VariantModal({ v, onClose, onSave }) {
  const [f, setF] = useState(v || { size: '', weight: '', capacity: '', length: '', width: '', height: '' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal title={v ? `Sửa biến thể ${v.size}` : 'Thêm biến thể (kích thước)'} onClose={onClose} footer={<>
      <button className="btn btn-outline" onClick={onClose}>Hủy</button>
      <button className="btn btn-primary" onClick={async () => { try { await onSave(f); onClose(); } catch (e) { setErr(e.message); } }}>Lưu</button>
    </>}>
      <div className="form-grid">
        <Field label="Kích thước" required className="full"><input className="input" value={f.size} onChange={set('size')} placeholder="VD: 24 inch, Size M" /></Field>
        <Field label="Khối lượng (kg)"><input className="input" type="number" step="0.01" value={f.weight ?? ''} onChange={set('weight')} /></Field>
        <Field label="Dung tích (lít)"><input className="input" type="number" step="0.1" value={f.capacity ?? ''} onChange={set('capacity')} /></Field>
        <Field label="Dài (cm)"><input className="input" type="number" value={f.length ?? ''} onChange={set('length')} /></Field>
        <Field label="Rộng (cm)"><input className="input" type="number" value={f.width ?? ''} onChange={set('width')} /></Field>
        <Field label="Cao (cm)"><input className="input" type="number" value={f.height ?? ''} onChange={set('height')} /></Field>
      </div>
      {err && <div className="alert alert-danger mt-16">{err}</div>}
    </Modal>
  );
}

function AddColorModal({ variant, colors, onClose, onSave, onCreateColor }) {
  const used = new Set(variant.colors.map((c) => c.colorId));
  const [colorId, setColorId] = useState('');
  const [stock, setStockV] = useState(0);
  const [hex, setHex] = useState('#');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  return (
    <Modal title={`Thêm màu cho ${variant.size}`} onClose={onClose} footer={<>
      <button className="btn btn-outline" onClick={onClose}>Hủy</button>
      <button className="btn btn-primary" disabled={!colorId} onClick={async () => { try { await onSave(colorId, stock); onClose(); } catch (e) { setErr(e.message); } }}>Thêm</button>
    </>}>
      <div className="label mb-8">Chọn màu có sẵn</div>
      <div className="row wrap mb-16" style={{ gap: 10 }}>
        {colors.filter((c) => !used.has(c.colorId)).map((c) => (
          <button key={c.colorId} type="button" className={`chip ${colorId === c.colorId ? 'active' : ''}`} onClick={() => setColorId(c.colorId)}>
            <span className="swatch sm" style={{ background: c.colorId }} /> {c.name}
          </button>
        ))}
      </div>
      <Field label="Tồn kho ban đầu"><input className="input" type="number" min={0} value={stock} onChange={(e) => setStockV(e.target.value)} /></Field>
      <hr />
      <div className="label mb-8">Hoặc tạo màu mới (mã màu = HEX)</div>
      <div className="row">
        <input type="color" value={hex.length === 7 ? hex : '#000000'} onChange={(e) => setHex(e.target.value.toUpperCase())} style={{ width: 44, height: 42, border: 0, background: 'none' }} />
        <input className="input mono" style={{ width: 120 }} value={hex} onChange={(e) => setHex(e.target.value.toUpperCase())} />
        <input className="input" placeholder="Tên màu" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="button" className="btn btn-outline" onClick={async () => { try { await onCreateColor(hex, name); setColorId(hex); setName(''); } catch (e) { setErr(e.message); } }}>Tạo</button>
      </div>
      {err && <div className="alert alert-danger mt-16">{err}</div>}
    </Modal>
  );
}

export default function InventoryPage({ query }) {
  const toast = useToast();
  const products = useAsync(() => listProductsAdmin({}), []);
  const colors = useAsync(() => listColors(), []);
  const pid = query.product || '';
  const prod = useAsync(async () => {
    if (!pid) return null;
    const [product, variants, stocks] = await Promise.all([getProductAdmin(pid), getStaffProductVariants(pid), getStaffProductStocks(pid)]);
    return { ...product, variants: variants.map((variant) => ({ ...variant,
      colors: stocks.filter(({ id }) => id.variantId === variant.variantId)
        .map(({ color, stock }) => ({ ...color, stock: stock ?? color.stock })),
    })) };
  }, [pid]);
  const photos = useAsync(async () => pid ? { pid, rows: await getStaffProductImages(pid) } : null, [pid]);
  const [modal, setModal] = useState(null);
  const [photoTarget, setPhotoTarget] = useState(null);
  const [edits, setEdits] = useState({});
  const [savingStock, setSavingStock] = useState(null);
  const [search, setSearch] = useState('');
  const [publishing, setPublishing] = useState(false);
  useEffect(() => { setModal(null); setPhotoTarget(null); setEdits({}); }, [pid]);

  const list = (products.data || []).filter((p) => `${p.brand} ${p.productName}`.toLowerCase().includes(search.trim().toLowerCase()));
  const p = prod.data;
  const images = photos.data?.pid === pid ? photos.data.rows : [];
  const photosReady = photos.data?.pid === pid && !photos.error;
  const shared = images.filter(({ variantId }) => !variantId);
  const draft = p?.expectedImageCount != null;
  const missingPhotos = draft ? p.expectedImageCount - images.filter(({ displayOrder }) => displayOrder != null).length : 0;
  const ready = p?.variants.length && p.variants.every((variant) => variant.colors.length);
  const productColors = [...new Map((p?.variants ?? []).flatMap((variant) =>
    variant.colors.map((color) => [color.colorId, color]))).values()];

  async function saveStock(variantId, colorId, currentStock) {
    const key = variantId + colorId;
    if (savingStock) return;
    setSavingStock(key);
    try { await setStock(variantId, colorId, edits[key], currentStock); toast.success('Đã cập nhật tồn kho'); setEdits((rows) => ({ ...rows, [key]: undefined })); await prod.reload(); }
    catch (e) { toast.error(e.message); }
    finally { setSavingStock(null); }
  }

  async function publish() {
    setPublishing(true);
    try {
      await publishProductDraft(pid);
      toast.success('Đã mở bán sản phẩm');
      await Promise.all([prod.reload(), products.reload()]);
    } catch (error) { toast.error(error.message); }
    finally { setPublishing(false); }
  }

  return (
    <AdminLayout title="Biến thể & tồn kho">
      <div className="grid-2" style={{ gridTemplateColumns: '320px 1fr', alignItems: 'start' }}>
        <div className="card chat-list">
          <div className="card-header"><input className="input input-sm" placeholder="Tìm sản phẩm…" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <div style={{ maxHeight: 'calc(100vh - 220px)', overflow: 'auto' }}>
            {products.loading ? <Spinner /> : products.error ? <ErrorBox error={products.error} /> : list.map((x) => (
              <button type="button" key={x.productId} className={`chat-list-item ${x.productId === pid ? 'active' : ''}`} onClick={() => navigate('/admin/inventory' + buildQuery({ product: x.productId }))}>
                <div className="thumb" style={{ width: 40, height: 40 }}><ProductImage product={x} /></div>
                <div className="flex-1 small"><div className="bold">{x.brand} {x.productName}</div><div className="xs muted">{x.categoryName}{x.expectedImageCount != null ? ' · Bản nháp' : x.totalStock != null ? ` · tồn ${x.totalStock}` : ''}</div></div>
                {x.totalStock <= 5 && <span className="badge badge-warning plain">{x.totalStock}</span>}
              </button>
            ))}
          </div>
        </div>
        <div>
          {!pid ? <div className="card"><Empty icon="layers" title="Chọn một sản phẩm bên trái">để xem và cập nhật tồn kho theo kích thước – màu.</Empty></div>
            : prod.error ? <ErrorBox error={prod.error} /> : prod.loading || p?.productId !== pid ? <Spinner /> : (
              <div className="stack" style={{ gap: 16 }}>
                <div className="card card-body row-between wrap">
                  <div className="row"><div className="thumb"><ProductImage product={p} /></div>
                    <div><h3 className="mb-0">{p.displayName || `${p.brand} ${p.productName}`}</h3><div className="small muted">Tối đa {p.maxQuantityPerOrder}/biến thể–màu mỗi đơn</div></div></div>
                  <div className="row wrap">
                    {draft && <Badge tone="neutral">Bản nháp</Badge>}
                    <Link to={`/admin/products/${p.productId}`} className="btn btn-outline btn-sm"><Icon name="edit" size={16} /> Sửa sản phẩm</Link>
                    <button className="btn btn-primary btn-sm" onClick={() => setModal({ type: 'variant' })}><Icon name="plus" size={16} /> Thêm kích thước</button>
                    {draft && <button type="button" className="btn btn-success btn-sm" disabled={publishing || !ready || !photosReady || missingPhotos > 0} onClick={publish}>
                      {publishing ? 'Đang mở bán…' : 'Mở bán'}
                    </button>}
                  </div>
                </div>
                {!ready && draft && <p className="small muted">Thêm ít nhất một kích thước và cấu hình màu, tồn kho cho từng kích thước để mở bán.</p>}
                <div className="card card-body row-between wrap">
                  <div><h3 className="mb-0">Ảnh dùng chung</h3><span className="small muted">
                    {missingPhotos > 0 ? `Bản nháp còn thiếu ${missingPhotos} ảnh đã đăng ký.` : 'Ảnh cho toàn sản phẩm hoặc dùng chung theo màu.'}
                  </span></div>
                  <PhotoAction photos={shared} label="Ảnh dùng chung" disabled={!photosReady}
                    onClick={() => setPhotoTarget({ label: 'Ảnh dùng chung' })} />
                  {photos.error && <><ErrorBox error={photos.error} /><button className="btn btn-outline btn-sm" onClick={photos.reload}>Tải lại ảnh</button></>}
                </div>
                {!p.variants.length && <div className="card"><Empty icon="layers" title="Chưa có biến thể">Thêm kích thước, sau đó thêm màu và số lượng tồn.</Empty></div>}
                {p.variants.map((v) => (
                  <div key={v.variantId} className="card">
                    <div className="card-header">
                      <div><h3 className="mb-0">{v.size}</h3><div className="xs muted">{v.weight ?? '—'} kg · {v.capacity ?? '—'} L · {v.length ?? '—'}×{v.width ?? '—'}×{v.height ?? '—'} cm</div></div>
                      <div className="row">
                        <button className="btn btn-ghost btn-sm" onClick={() => setModal({ type: 'variant', v })}><Icon name="edit" size={16} /> Sửa</button>
                        <button className="btn btn-outline btn-sm" onClick={() => setModal({ type: 'color', v })}><Icon name="palette" size={16} /> Thêm màu</button>
                      </div>
                    </div>
                    <div className="table-wrap"><table className="table">
                      <thead><tr><th>Màu</th><th className="right">Tồn kho hiện tại</th><th>Cập nhật</th><th>Ảnh</th></tr></thead>
                      <tbody>
                        {v.colors.map((c) => {
                          const key = v.variantId + c.colorId;
                          const val = edits[key];
                          return (
                            <tr key={c.colorId}>
                              <td><div className="row"><span className="swatch" style={{ background: c.colorId, cursor: 'default' }} /> {c.name}</div></td>
                              <td className="right"><span className={`badge plain ${c.stock === 0 ? 'badge-danger' : c.stock <= 5 ? 'badge-warning' : 'badge-success'}`}>{c.stock}</span></td>
                              <td>
                                <div className="row">
                                  <input className="input input-sm" type="number" min={0} style={{ width: 90 }} value={val ?? c.stock} onChange={(e) => setEdits({ ...edits, [key]: e.target.value })} />
                                  <button className="btn btn-outline btn-sm" title="Nhập thêm 10" onClick={() => setEdits({ ...edits, [key]: Number(val ?? c.stock) + 10 })}>+10</button>
                                  <button className="btn btn-primary btn-sm" disabled={!!savingStock || val === undefined || val === '' || Number(val) === c.stock} onClick={() => saveStock(v.variantId, c.colorId, c.stock)}>Lưu</button>
                                </div>
                              </td>
                              <td><PhotoAction photos={images.filter((image) => image.variantId === v.variantId && image.colorId === c.colorId)}
                                label={`${v.size} · ${c.name}`} disabled={!photosReady}
                                onClick={() => setPhotoTarget({ variantId: v.variantId, colorId: c.colorId, label: `${v.size} · ${c.name}` })} /></td>
                            </tr>
                          );
                        })}
                        {!v.colors.length && <tr><td colSpan={4} className="muted small center">Chưa có màu nào</td></tr>}
                      </tbody>
                    </table></div>
                  </div>
                ))}
              </div>
            )}
        </div>
      </div>
      {modal?.type === 'variant' && <VariantModal v={modal.v} onClose={() => setModal(null)} onSave={async (f) => { await saveVariant(p.productId, f); toast.success('Đã lưu biến thể'); prod.reload(); }} />}
      {modal?.type === 'color' && <AddColorModal variant={modal.v} colors={colors.data || []} onClose={() => setModal(null)}
        onCreateColor={async (hex, name) => { await createColor(hex, name); toast.success('Đã tạo màu ' + name); colors.reload(); }}
        onSave={async (colorId, stock) => { await setStock(modal.v.variantId, colorId, stock); toast.success('Đã thêm màu'); prod.reload(); }} />}
      {photoTarget && p?.productId === pid && <InventoryImages product={p} target={photoTarget} colors={productColors}
        images={images} onReload={photos.reload} onClose={() => setPhotoTarget(null)} />}
    </AdminLayout>
  );
}
