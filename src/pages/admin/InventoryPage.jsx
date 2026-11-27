// [TV1] UC19 – Quản lý biến thể (kích thước), màu sắc, tồn kho theo biến thể–màu.
import { useRef, useState } from 'react';
import { Link } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, Empty, Field, Modal, ProductImage, ErrorBox, Badge } from '../../components/ui.jsx';
import { getProductAdmin, saveVariant, setStock, listColors, createColor, renameColor,
  getStaffProductVariants, getStaffProductStocks, getStaffProductImages, publishProductDraft, uploadProductImage, updateStockImage } from '../../services/productAdminService.js';
import { useToast } from '../../store/hooks.js';
import { money } from '../../utils/format.js';
import { calcSalePrice } from '../../utils/pricing.js';
import ProductImagePreview from './ProductImagePreview.jsx';

const VARIANT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const VARIANT_IMAGE_ERROR = 'Chỉ chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB.';
const validVariantImage = (file) => VARIANT_IMAGE_TYPES.includes(file.type) && file.size <= 5 * 1024 * 1024;

function VariantPhotoAction({ productId, variantId, color, fallbackUrl, onSaved }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pendingUrl, setPendingUrl] = useState(null);
  const imageUrl = color.imageUrl || fallbackUrl;

  async function save({ file, url }) {
    setBusy(true);
    setError('');
    try {
      const uploadedUrl = url ?? await uploadProductImage(productId, file);
      setPendingUrl(uploadedUrl);
      await updateStockImage(variantId, color.colorId, uploadedUrl);
      setPendingUrl(null);
      await onSaved();
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }

  return <div className="stack-sm">
    <div className="inventory-row-photo">
      {imageUrl ? <ProductImagePreview className="inventory-row-thumb" src={imageUrl} label={`Ảnh màu ${color.name}`} />
        : <span className="inventory-row-thumb inventory-row-placeholder" role="img" aria-label="Chưa có ảnh"><Icon name="image" size={16} /></span>}
      <input ref={input} type="file" hidden accept={VARIANT_IMAGE_TYPES.join(',')} onChange={(event) => {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file) return;
        if (!validVariantImage(file)) { setError(VARIANT_IMAGE_ERROR); return; }
        setPendingUrl(null);
        save({ file });
      }} />
      <button type="button" className="btn btn-outline btn-sm inventory-row-button" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Đang cập nhật…' : 'Cập nhật hình'}
      </button>
    </div>
    {error && <p className="small" role="alert">{error}</p>}
    {pendingUrl && !busy && <button type="button" className="btn btn-outline btn-sm" onClick={() => save({ url: pendingUrl })}>Thử lưu lại</button>}
  </div>;
}

function VariantModal({ v, packagingCost, onClose, onSave }) {
  const [f, setF] = useState(v || { size: '', weight: '', capacity: '', length: '', width: '', height: '', originalPrice: '' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const originalPrice = Number(f.originalPrice);
  const maxOriginalPrice = Math.floor(2147483647 / 1000) * 700 - (packagingCost ?? 0);
  const validPrice = Number.isInteger(originalPrice) && originalPrice >= 1001 && originalPrice <= maxOriginalPrice;
  const salePrice = validPrice && packagingCost != null ? calcSalePrice(originalPrice, packagingCost)
    : validPrice && originalPrice === v?.originalPrice ? v.salePrice : null;
  return (
    <Modal size="variant-modal" title={v ? `Sửa biến thể ${v.size}` : 'Thêm biến thể (kích thước)'} onClose={onClose} footer={<>
      <button className="btn btn-outline" onClick={onClose}>Hủy</button>
      <button className="btn btn-primary" disabled={!validPrice || !f.size.trim()} onClick={async () => { try { await onSave(f); onClose(); } catch (e) { setErr(e.message); } }}>Lưu</button>
    </>}>
      <div className="form-grid variant-form">
        {v && <Field label="ID biến thể"><input className="input mono" value={v.variantId} readOnly /></Field>}
        <Field label="Kích thước" required className={v ? undefined : 'full'}><input className="input" value={f.size} onChange={set('size')} placeholder="VD: 24 inch, Size M" /></Field>
        <Field label="Khối lượng (kg)"><input className="input" type="number" step="0.01" value={f.weight ?? ''} onChange={set('weight')} /></Field>
        <Field label="Dung tích (lít)"><input className="input" type="number" step="0.1" value={f.capacity ?? ''} onChange={set('capacity')} /></Field>
        <Field label="Dài (cm)" className="variant-dimension"><input className="input" type="number" value={f.length ?? ''} onChange={set('length')} /></Field>
        <Field label="Rộng (cm)" className="variant-dimension"><input className="input" type="number" value={f.width ?? ''} onChange={set('width')} /></Field>
        <Field label="Cao (cm)" className="variant-dimension"><input className="input" type="number" value={f.height ?? ''} onChange={set('height')} /></Field>
        <Field label="Giá nhập (đồng)" required hint="Số nguyên lớn hơn 1.000đ"
          error={f.originalPrice && !validPrice ? `Nhập số nguyên từ 1.001đ đến ${money(maxOriginalPrice)}.` : null}>
          <input className="input" type="number" min={1001} max={maxOriginalPrice} step={1} value={f.originalPrice ?? ''} onChange={set('originalPrice')} />
        </Field>
        <Field label="Giá bán" hint="(Giá nhập + phí đóng gói) / 70%, làm tròn lên hàng nghìn">
          <input className="input" readOnly value={salePrice == null ? '—' : money(salePrice)} />
        </Field>
      </div>
      {err && <div className="alert alert-danger mt-16">{err}</div>}
    </Modal>
  );
}

function paletteHex(hue, lightness) {
  return '#' + [0, 8, 4].map((offset) => {
    const channel = (offset + hue / 30) % 12;
    const value = lightness - Math.min(lightness, 1 - lightness) * Math.max(-1, Math.min(channel - 3, 9 - channel, 1));
    return Math.round(value * 255).toString(16).padStart(2, '0');
  }).join('').toUpperCase();
}

const paletteRadius = 5;
const INITIAL_VARIANT_STOCK = 5;
const paletteRows = Array.from({ length: paletteRadius * 2 + 1 }, (_, index) => {
  const row = index - paletteRadius;
  const length = paletteRadius * 2 + 1 - Math.abs(row);
  return Array.from({ length }, (_, column) => {
    const x = column - (length - 1) / 2;
    const y = row * Math.sqrt(3) / 2;
    return paletteHex((Math.atan2(y, x) * 180 / Math.PI + 300) % 360,
      1 - Math.min(1, Math.hypot(x, y) / paletteRadius) * 0.68);
  });
});

function suggestColorName(hex) {
  const [red, green, blue] = hex.slice(1).match(/../g).map((channel) => parseInt(channel, 16) / 255);
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  const lightness = (max + min) / 2;
  if (lightness <= 0.08) return 'Đen';
  if (lightness >= 0.96) return 'Trắng';
  if (delta < 0.12) return lightness < 0.35 ? 'Xám đậm' : lightness > 0.75 ? 'Xám nhạt' : 'Xám';

  const sector = max === red ? (green - blue) / delta
    : max === green ? (blue - red) / delta + 2 : (red - green) / delta + 4;
  const hue = (sector * 60 + 360) % 360;
  if (hue >= 15 && hue < 50 && lightness < 0.38) return 'Nâu';
  if (hue >= 208 && hue < 260 && lightness < 0.25) return 'Xanh navy';

  const tones = [
    [15, 'Đỏ'], [45, 'Cam'], [67, 'Vàng'], [90, 'Xanh lá mạ'], [155, 'Xanh lá'],
    [200, 'Xanh ngọc'], [255, 'Xanh dương'], [292, 'Tím'], [345, 'Hồng'], [360, 'Đỏ'],
  ];
  const name = tones.find(([end]) => hue < end)[1];
  return lightness > 0.77 ? name + ' nhạt' : lightness < 0.26 ? name + ' đậm' : name;
}

function AddColorModal({ productId, variant, colors, onClose, onSave, onCreateColor, onRenameColor }) {
  const photoInput = useRef(null);
  const used = new Set(variant.colors.map((c) => c.colorId.toUpperCase()));
  const [createdColor, setCreatedColor] = useState(null);
  const [stock, setStock] = useState(String(INITIAL_VARIANT_STOCK));
  const [hex, setHex] = useState('#');
  const [nameOverride, setNameOverride] = useState(null);
  const [err, setErr] = useState('');
  const [photo, setPhoto] = useState(null);
  const [uploadedUrl, setUploadedUrl] = useState(null);
  const [busy, setBusy] = useState(false);
  const validHex = /^#[0-9A-F]{6}$/.test(hex);
  const existing = createdColor?.colorId.toUpperCase() === hex ? createdColor
    : colors.find((color) => color.colorId.toUpperCase() === hex);
  const name = nameOverride ?? existing?.name ?? (validHex ? suggestColorName(hex) : '');
  const trimmedName = name.trim();
  const renaming = Boolean(existing) && trimmedName !== existing.name;
  const quantity = Number(stock);
  const validStock = stock !== '' && Number.isInteger(quantity) && quantity >= 0 && quantity <= 2147483647;
  const canSubmit = validStock && validHex && !used.has(hex) && trimmedName && !renaming;
  const close = () => { if (!busy) onClose(); };

  function selectColor(value) {
    if (value === hex) return;
    setHex(value);
    setNameOverride(null);
    setErr('');
  }

  async function saveColorName() {
    if (busy || !renaming || !trimmedName) return;
    setBusy(true);
    setErr('');
    try {
      const saved = await onRenameColor(existing.colorId, trimmedName);
      setCreatedColor(saved);
      setNameOverride(null);
    } catch (error) { setErr(error.message); }
    finally { setBusy(false); }
  }
  async function submit() {
    if (busy || !canSubmit) return;
    setBusy(true);
    setErr('');
    try {
      const colorId = existing?.colorId ?? hex;
      if (!existing) {
        await onCreateColor(colorId, trimmedName);
        setCreatedColor({ colorId, name: trimmedName });
      }
      const imageUrl = uploadedUrl ?? (photo ? await uploadProductImage(productId, photo) : undefined);
      if (imageUrl) setUploadedUrl(imageUrl);
      await onSave(colorId, quantity, imageUrl);
      setHex('#');
      setNameOverride(null);
      setCreatedColor(null);
      setStock(String(INITIAL_VARIANT_STOCK));
      setPhoto(null);
      setUploadedUrl(null);
      if (photoInput.current) photoInput.current.value = '';
    } catch (error) { setErr(error.message); }
    finally { setBusy(false); }
  }
  return (
    <Modal title={`Thêm biến thể · ${variant.size}`} onClose={close} footer={<>
      <button className="btn btn-outline" disabled={busy} onClick={close}>Hủy</button>
      <button className="btn btn-primary" disabled={busy || !canSubmit} onClick={submit}>{busy ? 'Đang xử lý…' : 'Thêm biến thể'}</button>
    </>}>
      <details open className="mb-16 inventory-custom-color">
        <summary>Chọn màu</summary>
        <div className="inventory-palette" role="group" aria-label="Bảng chọn màu">
          {paletteRows.map((row, index) => <div key={index} className="inventory-palette-row">
            {row.map((color, column) => <button key={column} type="button" title={color} aria-label={color} aria-pressed={hex === color} disabled={busy}
              style={{ background: color }} onClick={() => selectColor(color)} />)}
          </div>)}
        </div>
        <div className="row wrap">
          <span className="swatch sm" style={{ background: validHex ? hex : 'transparent' }} />
          <input className="input mono" aria-label="Mã màu HEX" style={{ width: 110 }} maxLength={7} disabled={busy} value={hex} onChange={(e) => selectColor(e.target.value.toUpperCase())} />
          <input className="input" aria-label="Tên màu" placeholder="Tên màu" maxLength={60} disabled={busy} value={name}
            aria-describedby={renaming ? 'shared-color-name-hint' : undefined}
            onChange={(event) => setNameOverride(event.target.value)} />
        </div>
        {renaming && <div className="row wrap mt-8">
          <p id="shared-color-name-hint" className="small muted mb-0">Tên mới áp dụng cho mọi sản phẩm dùng mã màu này.</p>
          <button type="button" className="btn btn-outline btn-sm" disabled={busy || !trimmedName} onClick={saveColorName}>Lưu tên màu</button>
        </div>}
        {used.has(hex) && <p className="small muted">Màu này đã có ở kích thước đang chọn.</p>}
      </details>
      <div className="stack-sm">
        <Field label="Tồn kho ban đầu" error={!validStock && 'Nhập số nguyên từ 0 đến 2.147.483.647.'}>
          <input className="input" type="number" min={0} max={2147483647} step={1} value={stock} disabled={busy}
            aria-invalid={!validStock} onChange={(event) => setStock(event.target.value)} />
        </Field>
        <Field label="Thêm ảnh biến thể" hint="JPG, PNG hoặc WebP · tối đa 5 MB">
          <input ref={photoInput} className="input" type="file" accept={VARIANT_IMAGE_TYPES.join(',')} disabled={busy} onChange={(event) => {
            const file = event.target.files[0];
            setUploadedUrl(null);
            setPhoto(null);
            setErr('');
            if (!file) return;
            if (!validVariantImage(file)) {
              event.target.value = '';
              setErr(VARIANT_IMAGE_ERROR);
              return;
            }
            setPhoto(file);
          }} />
        </Field>
      </div>
      {err && <div className="alert alert-danger mt-16">{err}</div>}
    </Modal>
  );
}

export default function InventoryPanel({ productId: pid, onProductChanged }) {
  const toast = useToast();
  const colors = useAsync(() => listColors(), []);
  const prod = useAsync(async () => {
    if (!pid) return null;
    const [product, variants, stocks] = await Promise.all([getProductAdmin(pid), getStaffProductVariants(pid), getStaffProductStocks(pid)]);
    return { ...product, variants: variants.map((variant) => ({ ...variant,
      colors: stocks.filter(({ id }) => id.variantId === variant.variantId)
        .map(({ color, stock, imageUrl }) => ({ ...color, imageUrl: imageUrl ?? color.imageUrl, stock: stock ?? color.stock })),
    })) };
  }, [pid]);
  const photos = useAsync(async () => pid ? { pid, rows: await getStaffProductImages(pid) } : null, [pid]);
  const [modal, setModal] = useState(null);
  const [edits, setEdits] = useState({});
  const [savingStock, setSavingStock] = useState(null);
  const [publishing, setPublishing] = useState(false);
  const p = prod.data?.productId === pid ? prod.data : null;
  const images = photos.data?.pid === pid ? photos.data.rows : [];
  const photosReady = photos.data?.pid === pid && !photos.error;
  const draft = p?.expectedImageCount != null;
  const missingPhotos = draft ? p.expectedImageCount - images.filter(({ displayOrder }) => displayOrder != null).length : 0;
  const ready = p?.variants.length && p.variants.every((variant) => variant.colors.length);

  async function saveStock(variantId, colorId, currentStock) {
    const key = variantId + colorId;
    if (savingStock) return;
    setSavingStock(key);
    const submitted = edits[key];
    try {
      await setStock(variantId, colorId, submitted, currentStock);
      await Promise.all([prod.refresh(), onProductChanged()]);
      setEdits((rows) => rows[key] === submitted ? { ...rows, [key]: undefined } : rows);
      toast.success('Đã cập nhật tồn kho');
    }
    catch (e) { toast.error(e.message); }
    finally { setSavingStock(null); }
  }

  async function publish() {
    setPublishing(true);
    try {
      await publishProductDraft(pid);
      toast.success('Đã mở bán sản phẩm');
      await Promise.all([prod.reload(), onProductChanged()]);
    } catch (error) { toast.error(error.message); }
    finally { setPublishing(false); }
  }

  return (
    <div className="product-inventory-panel">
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
            {missingPhotos > 0 && <p className="small muted">Bản nháp còn thiếu {missingPhotos} ảnh đã đăng ký. <Link className="link" to={`/admin/products/${p.productId}`}>Thêm ảnh trong chi tiết sản phẩm</Link></p>}
            {draft && photos.error && <div><ErrorBox error={photos.error} /><button type="button" className="btn btn-outline btn-sm" onClick={photos.reload}>Tải lại ảnh</button></div>}
            {!p.variants.length && <div className="card"><Empty icon="layers" title="Chưa có biến thể">Thêm kích thước, sau đó thêm màu và số lượng tồn.</Empty></div>}
            {p.variants.map((v) => (
              <div key={v.variantId} className="card">
                <div className="card-header">
                  <div>
                    <div className="row wrap inventory-variant-meta">
                      <h3 className="mb-0">{v.size}</h3>
                      <span className="xs muted">ID biến thể <span className="mono">{v.variantId}</span></span>
                      <span className="small">Giá bán <strong>{v.salePrice == null ? '—' : money(v.salePrice)}</strong></span>
                    </div>
                    <div className="xs muted">{v.weight ?? '—'} kg · {v.capacity ?? '—'} L · {v.length ?? '—'}×{v.width ?? '—'}×{v.height ?? '—'} cm</div>
                  </div>
                  <div className="row">
                    <button className="btn btn-ghost btn-sm" onClick={() => setModal({ type: 'variant', v })}><Icon name="edit" size={16} /> Sửa</button>
                    <button className="btn btn-outline btn-sm" onClick={() => setModal({ type: 'color', v })}><Icon name="palette" size={16} /> Thêm biến thể</button>
                  </div>
                </div>
                <div className="table-wrap"><table className="table">
                  <thead><tr><th>Màu</th><th>Tồn kho</th><th>Trạng thái</th><th>Ảnh</th></tr></thead>
                  <tbody>
                    {v.colors.map((c) => {
                      const key = v.variantId + c.colorId;
                      const val = edits[key];
                      return (
                        <tr key={c.colorId}>
                          <td><div className="row"><span className="swatch" style={{ background: c.colorId, cursor: 'default' }} /> {c.name}</div></td>
                          <td>
                            <div className="inventory-row-stock">
                              <input className="input input-sm" type="number" min={0} max={2147483647} step={1} aria-label={`Tồn kho ${v.size} · ${c.name}`} value={val ?? c.stock}
                                onChange={(e) => setEdits({ ...edits, [key]: e.target.value })} />
                              <button type="button" className="btn btn-primary btn-sm inventory-row-button" disabled={!!savingStock || val === undefined || val === '' || Number(val) === c.stock} onClick={() => saveStock(v.variantId, c.colorId, c.stock)}>Lưu</button>
                            </div>
                          </td>
                          <td>{c.stock === 0 ? <Badge tone="danger">Đã hết</Badge>
                            : c.stock <= 5 ? <Badge tone="warning">Sắp hết</Badge>
                              : <Badge tone="success">Còn hàng</Badge>}</td>
                          <td><VariantPhotoAction productId={p.productId} variantId={v.variantId} color={c}
                            fallbackUrl={images.find((image) => image.variantId === v.variantId && image.colorId === c.colorId)?.imageUrl}
                            onSaved={async () => { await prod.refresh(); toast.success('Đã cập nhật hình biến thể'); }} /></td>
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
      {modal?.type === 'variant' && <VariantModal v={modal.v} packagingCost={p.packagingCost ?? p.category?.packagingCost}
        onClose={() => setModal(null)} onSave={async (f) => {
          await saveVariant(p.productId, f);
          toast.success('Đã lưu biến thể');
          await Promise.all([prod.reload(), onProductChanged()]);
        }} />}
      {modal?.type === 'color' && <AddColorModal productId={pid}
        variant={p?.variants.find((variant) => variant.variantId === modal.v.variantId) ?? modal.v}
        colors={colors.data || []} onClose={() => setModal(null)}
        onCreateColor={async (hex, name) => { await createColor(hex, name); colors.reload(); }}
        onRenameColor={async (hex, name) => {
          const saved = await renameColor(hex, name);
          await Promise.all([colors.refresh(), prod.refresh()]);
          toast.success('Đã lưu tên màu');
          return saved;
        }}
        onSave={async (colorId, stock, imageUrl) => {
          await setStock(modal.v.variantId, colorId, stock, undefined, imageUrl);
          toast.success('Đã thêm biến thể');
          await Promise.all([prod.refresh(), onProductChanged()]);
        }} />}
    </div>
  );
}
