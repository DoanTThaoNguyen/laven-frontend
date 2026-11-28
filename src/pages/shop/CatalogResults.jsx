import ProductCard from '../../components/ProductCard.jsx';
import { ErrorBox } from '../../components/ui.jsx';

export function CatalogGrid({ products, saleBadge = false }) {
  return <div className={saleBadge ? 'product-grid sale-grid' : 'product-grid'}>
    {products.map((product) => <ProductCard key={product.productId} p={product} saleBadge={saleBadge} />)}
  </div>;
}

export default function CatalogResults({ products, saleBadge, total = products.length, nextPage, loadMore, moreLoading, moreError }) {
  return <>
    <CatalogGrid products={products} saleBadge={saleBadge} />
    <div className="catalog-more">
      <p className="muted" role="status">Hiển thị {products.length} / {total} sản phẩm</p>
      {moreError && <ErrorBox error={moreError} />}
      {nextPage != null && <button type="button" className="btn btn-outline" disabled={moreLoading} onClick={loadMore}>
        {moreLoading ? 'Đang tải…' : moreError ? 'Thử tải lại' : 'Xem thêm sản phẩm'}
      </button>}
    </div>
  </>;
}
