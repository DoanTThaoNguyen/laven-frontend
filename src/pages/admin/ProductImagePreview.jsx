import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { thumbnailUrl } from '../../utils/image.js';

export default function ProductImagePreview({ src, file, label, className }) {
  const [localImage, setLocalImage] = useState(null);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const dialog = useRef(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setLocalImage({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  const image = file ? (localImage?.file === file ? localImage.url : null) : src;
  if (!image) return <span className={className} aria-hidden="true" />;

  return <>
    <button type="button" className="inventory-image-trigger" aria-label={`Xem ảnh lớn: ${label}`} onClick={() => {
      setFailed(false);
      setOpen(true);
    }}>
      <img className={className} src={thumbnailUrl(image)} loading="lazy" decoding="async" alt=""
        onError={(event) => { if (event.currentTarget.getAttribute('src') !== image) event.currentTarget.src = image; }} />
    </button>
    {open && <dialog ref={dialog} className="inventory-image-preview" aria-label={label}
      onClose={() => setOpen(false)}
      onKeyDown={(event) => { if (event.key === 'Escape') event.stopPropagation(); }}
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current.close(); }}>
      <button type="button" className="inventory-image-preview-close" aria-label="Đóng ảnh" autoFocus
        onClick={() => dialog.current.close()}><Icon name="x" /></button>
      {failed ? <p role="alert">Không tải được ảnh.</p>
        : <img src={image} alt={label} onError={() => setFailed(true)} />}
    </dialog>}
  </>;
}
