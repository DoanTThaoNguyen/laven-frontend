import { useQuery } from '@tanstack/react-query';
import { ProductImage, ErrorBox } from '../../components/ui.jsx';
import { Icon } from '../../components/Icon.jsx';
import { Link } from '../../router.jsx';
import { getFeaturedProducts } from '../../services/productService.js';
import { money } from '../../utils/format.js';

export default function FeaturedShowroom() {
  const result = useQuery({
    queryKey: ['public', 'products', 'featured'],
    queryFn: () => getFeaturedProducts(),
    staleTime: 2 * 60 * 1000,
  });
  const products = result.data?.slice(0, 5) ?? [];

  return (
    <section className="featured-showroom store-section" aria-labelledby="featured-title">
      <header className="featured-header">
        <h2 id="featured-title">Top 1 thịnh hành</h2>
      </header>
      {result.error ? <ErrorBox error={result.error} /> : result.isPending ? <p role="status">Đang tải sản phẩm…</p>
        : products.length === 0 ? <p>Hiện chưa có sản phẩm thịnh hành.</p> : (
          <ol className="featured-grid" aria-label="Xếp hạng sản phẩm thịnh hành" data-single={products.length === 1}>
            {products.map((product, index) => (
              <li className="featured-item" key={product.productId}>
                <Link to={`/products/${encodeURIComponent(product.productId)}`} className="featured-tile">
                  <div className="featured-tile-info">
                    <h3>{product.displayName}</h3>
                    {product.finalPrice != null && <strong className="featured-price">{money(product.finalPrice)}</strong>}
                    {product.discount > 0 && <div className="featured-price-before">
                      <del>{money(product.salePrice)}</del> <span>−{Math.round(product.discount * 100 / product.salePrice)}%</span>
                    </div>}
                    {product.purchaseCount != null && <span className="featured-sold">Đã bán: {product.purchaseCount.toLocaleString('vi-VN')} sản phẩm</span>}
                    <span className="featured-cta">Xem sản phẩm <Icon name="chevronRight" size={16} /></span>
                  </div>
                  <div className="featured-tile-image" aria-hidden="true">
                    <ProductImage product={product} priority={index < 2} transparentArt />
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        )}
    </section>
  );
}
