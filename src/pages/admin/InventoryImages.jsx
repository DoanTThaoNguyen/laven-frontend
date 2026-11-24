import { useEffect, useRef, useState } from 'react';
import {
  deleteStaffProductImage, saveStaffProductImage, setStaffProductCover, uploadProductImage,
} from '../../services/productAdminService.js';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function PendingPhoto({ file }) {
  const ref = useRef(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={ref} className="inventory-photo" alt="" />;
}

export default function InventoryImages({ product, target, colors, images, onReload, onClose }) {
  const dialog = useRef(null);
  const [queue, setQueue] = useState([]);
  const [sharedColor, setSharedColor] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState(null);
  const photos = images.filter(({ variantId, colorId }) => target.variantId
    ? variantId === target.variantId && colorId === target.colorId : !variantId);

  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  function choose(event) {
    const files = [...event.target.files];
    event.target.value = '';
    setError('');
    if (files.some((file) => !TYPES.includes(file.type) || file.size > 5 * 1024 * 1024)) {
      setError('Chỉ chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB mỗi ảnh.');
      return;
    }
    setQueue((rows) => [...rows, ...files.map((file) => ({
      key: crypto.randomUUID(), file, colorId: target.colorId || sharedColor || null,
    }))]);
  }

  function update(key, change) {
    setQueue((rows) => rows.map((row) => row.key === key ? { ...row, ...change } : row));
  }

  async function save() {
    setBusy(true);
    setError('');
    const used = new Set(images.map(({ displayOrder }) => displayOrder));
    try {
      for (const photo of queue) {
        let order = photo.order ?? null;
        if (order == null) {
          for (let index = 0; index < (product.expectedImageCount ?? 0); index += 1) {
            if (!used.has(index)) { order = index; break; }
          }
        }
        try {
          const imageUrl = photo.url ?? await uploadProductImage(product.productId, photo.file, order);
          update(photo.key, { url: imageUrl, order, error: '' });
          await saveStaffProductImage(product.productId, {
            imageUrl, variantId: target.variantId ?? null, colorId: photo.colorId, displayOrder: order,
          });
          used.add(order);
          setQueue((rows) => rows.filter(({ key }) => key !== photo.key));
        } catch (failure) {
          update(photo.key, { error: failure.message });
          break;
        }
      }
      await onReload();
    } finally {
      setBusy(false);
    }
  }

  async function changePhoto(action) {
    setBusy(true);
    setError('');
    try { await action(); await onReload(); setConfirmId(null); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }

  return (
    <dialog className="inventory-image-drawer" ref={dialog} aria-labelledby="inventory-image-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
      <div className="row-between inventory-drawer-head">
        <h3 id="inventory-image-title">{target.label}</h3>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={onClose}>Đóng</button>
      </div>
      <div className="inventory-drawer-body stack">
        {error && <p role="alert">{error}</p>}
        {photos.length === 0 && <p className="small muted">Chưa có ảnh.</p>}
        {photos.map((image) => (
          <div className="draft-image" key={image.productImageId}>
            <img className="inventory-photo" src={image.imageUrl} alt="" />
            <div className="stack-sm">
              {!target.variantId && <span className="small muted">{colors.find(({ colorId }) => colorId === image.colorId)?.name || 'Mọi kích thước và màu'}</span>}
              <div className="row wrap">
                {images[0]?.productImageId === image.productImageId ? <strong className="small">Ảnh bìa</strong>
                  : <button type="button" className="btn btn-outline btn-sm" disabled={busy}
                    onClick={() => changePhoto(() => setStaffProductCover(product.productId, image.productImageId))}>Đặt làm bìa</button>}
                {confirmId === image.productImageId ? <>
                  <button type="button" className="btn btn-outline btn-sm" disabled={busy}
                    onClick={() => changePhoto(() => deleteStaffProductImage(image.productImageId))}>Xác nhận xóa</button>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setConfirmId(null)}>Hủy</button>
                </> : <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setConfirmId(image.productImageId)}>Xóa ảnh</button>}
              </div>
            </div>
          </div>
        ))}
        {queue.map((photo) => <div className="draft-image" key={photo.key}>
          <PendingPhoto file={photo.file} />
          <div className="stack-sm">
            <span className="small">{photo.file.name}</span>
            {!target.variantId && photo.colorId && <span className="small muted">{colors.find(({ colorId }) => colorId === photo.colorId)?.name}</span>}
            {photo.error && <span className="small" role="alert">{photo.error}</span>}
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !!photo.url}
              onClick={() => setQueue((rows) => rows.filter(({ key }) => key !== photo.key))}>Bỏ ảnh</button>
          </div>
        </div>)}
        {!target.variantId && <label className="stack-sm">Dùng chung cho
          <select className="select" value={sharedColor} disabled={busy} onChange={(event) => setSharedColor(event.target.value)}>
            <option value="">Mọi kích thước và màu</option>
            {colors.map(({ colorId, name }) => <option key={colorId} value={colorId}>{name}</option>)}
          </select>
        </label>}
        <label className="stack-sm">Chọn ảnh <span className="small muted">JPG, PNG hoặc WebP · tối đa 5 MB mỗi ảnh</span>
          <input type="file" accept={TYPES.join(',')} multiple disabled={busy} onChange={choose} />
        </label>
        <button type="button" className="btn btn-primary" disabled={busy || !queue.length} onClick={save}>
          {busy ? 'Đang xử lý…' : queue.some(({ error }) => error) ? 'Thử lại' : 'Lưu ảnh'}
        </button>
      </div>
    </dialog>
  );
}
