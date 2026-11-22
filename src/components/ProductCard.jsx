// [TV1]
import { useEffect, useRef, useState } from 'react';
import { Link } from '../router.jsx';
import { money } from '../utils/format.js';
import { ProductImage } from './ui.jsx';
import { Icon } from './Icon.jsx';
import { getProductImages } from '../services/productService.js';
import { USE_MOCK } from '../api/http.js';

function CardImage({ product }) {
  const ref = useRef(null);
  const [loaded, setLoaded] = useState(null);
  const { productId } = product;
  const hasImage = Boolean(product.imageUrl || (product.images ?? product.imageUrls)?.length);

  useEffect(() => {
    if (USE_MOCK || hasImage || !productId) return;
    let active = true;
    const load = () => {
      getProductImages(productId).then((images) => {
        if (active) setLoaded({ productId, images });
      }).catch(() => { /* Keep the product illustration if images are unavailable. */ });
    };
    if (typeof IntersectionObserver === 'undefined') {
      load();
      return () => { active = false; };
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      load();
    }, { rootMargin: '240px' });
    observer.observe(ref.current);
    return () => { active = false; observer.disconnect(); };
  }, [productId, hasImage]);

  const imageProduct = !hasImage && loaded?.productId === productId ? { ...product, images: loaded.images } : product;
  return <div className="pcard-media" ref={ref}><ProductImage product={imageProduct} /></div>;
}

export default function ProductCard({ p }) {
  const pct = p.discount > 0 ? Math.round((p.discount / p.salePrice) * 100) : 0;
  const colors = p.colors ?? [];
  return (
    <Link className="pcard" to={`/products/${p.productId}`}>
      <div className="pcard-img">
        <CardImage product={p} />
        {pct > 0 && <span className="discount-tag">-{pct}%</span>}
        {p.totalStock === 0 && <span className="badge badge-neutral plain" style={{ position: 'absolute', top: 12, right: 12 }}>Hết hàng</span>}
      </div>
      <div className="pcard-body">
        <div className="pcard-brand">{p.brand}</div>
        <div className="pcard-name">{p.categoryName} {p.productName}</div>
        <div className="pcard-colors">
          {colors.slice(0, 6).map((c) => <span key={c.colorId} className="swatch sm" title={c.name} style={{ background: c.colorId }} />)}
          {colors.length > 6 && <span className="xs muted">+{colors.length - 6}</span>}
        </div>
        <div className="pcard-price">
          <span className={p.discount ? 'price-sale' : 'price'}>{money(p.finalPrice)}</span>
          {p.discount > 0 && <span className="price-old">{money(p.salePrice)}</span>}
        </div>
        {p.discount > 0 && <span className="pcard-saving">Tiết kiệm {money(p.discount)}</span>}
        <span className="pcard-view">Xem sản phẩm <Icon name="chevronRight" size={15} /></span>
      </div>
    </Link>
  );
}
