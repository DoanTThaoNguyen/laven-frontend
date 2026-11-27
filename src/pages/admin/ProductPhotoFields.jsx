import { useLayoutEffect, useRef } from 'react';
import ProductImagePreview from './ProductImagePreview.jsx';
import {
  clearStaffProductCover, deleteStaffProductImage, replaceStaffProductImage, saveStaffProductImage,
  setStaffProductCover, uploadProductImage,
} from '../../services/productAdminService.js';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export default function ProductPhotoFields({ photos, onChange, coverKey, onCover, onError, disabled, label, visibleLimit }) {
  const listRef = useRef(null);
  const scrollable = visibleLimit != null && photos.length > visibleLimit;

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!scrollable) return;

    const visibleRows = Array.from(list.children).slice(0, visibleLimit);
    function fitVisibleRows() {
      const lastRow = visibleRows[visibleRows.length - 1];
      const height = lastRow.getBoundingClientRect().bottom - list.getBoundingClientRect().top + list.scrollTop;
      list.style.maxHeight = Math.ceil(height) + 'px';
    }
    fitVisibleRows();

    // Recalculate when text or buttons wrap, or the cover label changes row height.
    const observer = new ResizeObserver(fitVisibleRows);
    visibleRows.forEach((row) => observer.observe(row));
    return () => {
      observer.disconnect();
      list.style.removeProperty('max-height');
    };
  }, [photos, scrollable, visibleLimit]);
  function select(event, key) {
    const files = Array.from(event.target.files);
    event.target.value = '';
    if (!files.length) return;
    if (files.some((file) => !IMAGE_TYPES.includes(file.type) || file.size === 0 || file.size > 5 * 1024 * 1024)) {
      onError('Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB mỗi ảnh.');
      return;
    }
    onError('');
    if (key) {
      onChange(photos.map((photo) => photo.key === key
        ? { ...photo, file: files[0], uploadedUrl: null } : photo));
      return;
    }
    const added = files.map((file) => ({ key: crypto.randomUUID(), file }));
    onChange([...photos, ...added]);
    if (!coverKey) onCover(added[0].key);
  }

  return <fieldset disabled={disabled} className="draft-fieldset stack-sm" aria-label={label}>
    <input type="file" aria-label={label} accept={IMAGE_TYPES.join(',')} multiple onChange={select} />
    <div ref={listRef} className={`product-photo-list${scrollable ? ' product-photo-list-scrollable' : ''}`}
      tabIndex={scrollable ? 0 : undefined} role={scrollable ? 'region' : undefined}
      aria-label={scrollable ? 'Danh sách ảnh dùng chung' : undefined}>
      {photos.map((photo, index) => {
        const name = photo.file?.name ?? 'Ảnh ' + (index + 1);
        return <div key={photo.key} className="draft-image">
          <ProductImagePreview className="inventory-photo-sm" src={photo.imageUrl} file={photo.file} label={name} />
          <div className="stack-sm" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <span className="small">{photo.removed ? name + ' · Chờ xóa' : name}</span>
            <div className="row wrap">
              {!photo.removed && <button type="button" className="btn btn-outline btn-sm"
                aria-pressed={coverKey === photo.key}
                onClick={() => onCover(coverKey === photo.key ? null : photo.key)}>
                {coverKey === photo.key ? 'Bỏ ảnh bìa' : 'Đặt làm ảnh bìa'}
              </button>}
              {photo.imageId && !photo.removed && <label className="btn btn-outline btn-sm">
                Thay ảnh<input type="file" className="product-photo-replace" aria-label={'Thay ' + name}
                  accept={IMAGE_TYPES.join(',')} onChange={(event) => select(event, photo.key)} />
              </label>}
              <button type="button" className="btn btn-outline btn-sm" onClick={() => {
                const next = photo.imageId
                  ? photos.map((item) => item.key === photo.key ? { ...item, removed: !item.removed } : item)
                  : photos.filter((item) => item.key !== photo.key);
                onChange(next);
                if (!photo.removed && coverKey === photo.key) {
                  onCover(next.find((item) => !item.removed)?.key ?? null);
                }
              }}>{photo.removed ? 'Khôi phục' : photo.imageId ? 'Xóa ảnh' : 'Bỏ ảnh'}</button>
            </div>
            {!photo.removed && coverKey === photo.key && <span className="small muted">Ảnh bìa</span>}
          </div>
        </div>;
      })}
    </div>
  </fieldset>;
}

export function photosHaveChanges(photos, coverKey, savedCoverId) {
  const cover = photos.find((photo) => photo.key === coverKey);
  const chosenCover = cover ? (!cover.removed ? cover.imageId ?? null : null)
    : coverKey === savedCoverId ? savedCoverId : null;
  return photos.some(({ file, removed }) => file || removed) || chosenCover !== savedCoverId;
}

export async function persistProductPhotos(productId, photos, coverKey, savedCoverId, onPhotos, onCover) {
  const current = [...photos];
  let firstError = null;
  for (let index = 0; index < current.length; index += 1) {
    const photo = current[index];
    if (!photo.file || photo.removed) continue;
    try {
      const imageUrl = photo.uploadedUrl ?? await uploadProductImage(productId, photo.file);
      current[index] = { ...photo, uploadedUrl: imageUrl };
      const saved = photo.imageId
        ? await replaceStaffProductImage(photo.imageId, { imageUrl })
        : await saveStaffProductImage(productId, { imageUrl });
      current[index] = { key: photo.key, imageId: saved.productImageId, imageUrl };
    } catch (error) {
      firstError ??= 'Ảnh “' + photo.file.name + '”: ' + error.message;
    }
  }
  onPhotos([...current]);

  const selected = current.find((photo) => photo.key === coverKey);
  const cover = selected?.removed ? null : selected;
  if (!cover || (cover.imageId && !cover.file)) {
    const coverId = cover?.imageId ?? (!selected && coverKey === savedCoverId ? savedCoverId : null);
    if (coverId !== savedCoverId) {
      try {
        if (coverId) await setStaffProductCover(productId, coverId);
        else await clearStaffProductCover(productId);
        savedCoverId = coverId;
        onCover(coverId);
      } catch (error) {
        firstError ??= 'Chưa cập nhật được ảnh bìa: ' + error.message;
      }
    }
  }

  const remaining = [];
  for (const photo of current) {
    // Giữ ảnh bìa cũ tới khi ảnh bìa mới được lưu hoặc đã bỏ ảnh bìa.
    if (!photo.removed || photo.imageId === savedCoverId) {
      remaining.push(photo);
      continue;
    }
    try {
      await deleteStaffProductImage(photo.imageId);
    } catch (error) {
      if (error.status !== 404) {
        remaining.push(photo);
        firstError ??= 'Chưa xóa được ảnh: ' + error.message;
      }
    }
  }
  onPhotos(remaining);
  return firstError;
}
