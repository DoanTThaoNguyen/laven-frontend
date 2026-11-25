// [TV2] Spring AI – thẻ sản phẩm kết quả AI + khối "Sản phẩm tương tự"
// Dùng ở trang chi tiết sản phẩm (file của TV1) chỉ bằng 1 dòng:
//   import SimilarProducts from '../../components/SimilarProducts.jsx';
//   <SimilarProducts productId={product.productId} />
import { Link } from '../router.jsx';
import { useAsync, ProductImage } from './ui.jsx';
import { getSimilarProducts } from '../services/aiService.js';
import { money } from '../utils/format.js';

/** item = { product (ProductResponse), finalPrice, salePrice, stock, score } */
export function AiProductCard({ item }) {
  const p = item.product;
  const out = item.stock === 0;
  return (
    <Link to={`/products/${p.productId}`} className="card" style={{ display: 'block', overflow: 'hidden', opacity: out ? 0.7 : 1 }}>
      <div style={{ aspectRatio: '1 / 1', background: 'var(--surface-2)', position: 'relative' }}>
        <ProductImage product={p} />
        {item.score != null && (
          <span className="badge badge-info" style={{ position: 'absolute', top: 10, left: 10 }} title="Độ giống theo ý nghĩa (cosine)">
            Giống {Math.round(item.score * 100)}%
          </span>
        )}
        {out && <span className="badge badge-danger" style={{ position: 'absolute', top: 10, right: 10 }}>Hết hàng</span>}
      </div>
      <div className="card-body stack-sm">
        <span className="xs muted">{[p.categoryName, p.brand].filter(Boolean).join(' · ')}</span>
        <span className="bold small" style={{ lineHeight: 1.35 }}>{p.productName}</span>
        <span className="row" style={{ gap: 8, alignItems: 'baseline' }}>
          <span className="price">{money(item.finalPrice)}</span>
          {item.salePrice > item.finalPrice && <s className="xs muted">{money(item.salePrice)}</s>}
        </span>
        {item.stock != null && item.stock > 0 && <span className="xs muted">Còn {item.stock} sản phẩm</span>}
      </div>
    </Link>
  );
}

export default function SimilarProducts({ productId, topK = 4, title = 'Sản phẩm tương tự' }) {
  const { data, loading, error } = useAsync(() => getSimilarProducts(productId, topK), [productId, topK]);
  // Không làm hỏng trang chi tiết nếu AI lỗi/chưa có chỉ mục: chỉ ẩn khối này
  if (loading || error || !data?.length) return null;
  return (
    <section className="mt-24">
      <div className="row-between mb-16">
        <h2 className="mb-0" style={{ fontSize: 20 }}>{title}</h2>
        <span className="xs muted">Gợi ý bằng AI theo mô tả sản phẩm</span>
      </div>
      <div className="grid-4">
        {data.map((it) => <AiProductCard key={it.product.productId} item={it} />)}
      </div>
    </section>
  );
}
