// [TV1]
import { Link } from '../router.jsx';
import { money } from '../utils/format.js';
import { ProductImage } from './ui.jsx';
import { Icon } from './Icon.jsx';

export default function ProductCard({ p }) {
  const pct = p.discount > 0 ? Math.round((p.discount / p.salePrice) * 100) : 0;
  const colors = p.colors ?? [];
  return (
    <Link className="pcard" to={`/products/${p.productId}`}>
      <div className="pcard-img">
        <ProductImage product={p} />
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
