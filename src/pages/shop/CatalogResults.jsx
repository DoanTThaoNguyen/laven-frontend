import { useState } from 'react';
import ProductCard from '../../components/ProductCard.jsx';

const BATCH_SIZE = 20;

export function CatalogGrid({ products, saleBadge = false }) {
  return <div className={saleBadge ? 'product-grid sale-grid' : 'product-grid'}>
    {products.map((product) => <ProductCard key={product.productId} p={product} saleBadge={saleBadge} />)}
  </div>;
}

export default function CatalogResults({ products, saleBadge }) {
  const [limit, setLimit] = useState(BATCH_SIZE);
  const visibleCount = Math.min(limit, products.length);
  return <>
    <CatalogGrid products={products.slice(0, visibleCount)} saleBadge={saleBadge} />
    <div className="catalog-more">
      <p className="muted" role="status">Hiển thị {visibleCount} / {products.length} sản phẩm</p>
      {visibleCount < products.length && <button type="button" className="btn btn-outline"
        onClick={() => setLimit((count) => count + BATCH_SIZE)}>
        Xem thêm sản phẩm
      </button>}
    </div>
  </>;
}
