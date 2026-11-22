// [TV1] UC01 – Tra cứu, tìm kiếm, lọc sản phẩm. Bộ lọc lưu trên URL để F5 hoặc gửi link vẫn giữ.
import { useState } from 'react';
import { Link, navigate, buildQuery } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import ProductCard from '../../components/ProductCard.jsx';
import { useAsync, Spinner, Empty, usePaged, Pager } from '../../components/ui.jsx';
import { getProducts, getCategories, getFilterOptions } from '../../services/productService.js';

const PRICE_RANGES = [
  ['', '', 'Tất cả'],
  ['0', '1000000', 'Dưới 1 triệu'],
  ['1000000', '2000000', '1 – 2 triệu'],
  ['2000000', '3500000', '2 – 3,5 triệu'],
  ['3500000', '', 'Trên 3,5 triệu'],
];

export default function ProductListPage({ query }) {
  const f = query;
  const set = (patch) => navigate('/products' + buildQuery({ ...f, ...patch }));
  const products = useAsync(() => getProducts(f), [JSON.stringify(f)]);
  const cats = useAsync(() => getCategories(), []);
  const opts = useAsync(() => getFilterOptions(), []);
  const paged = usePaged(products.data, 12);
  const [showFilter, setShowFilter] = useState(true);
  const catName = cats.data?.find((c) => c.categoryId === f.category)?.categoryName;
  const activeCount = ['category', 'brand', 'material', 'color', 'size', 'minPrice', 'maxPrice', 'onSale'].filter((k) => f[k]).length;

  return (
    <div className="container page">
      <div className="breadcrumb">
        <Link to="/">Trang chủ</Link> <Icon name="chevronRight" size={14} />
        <span>{catName || (f.onSale ? 'Đang khuyến mãi' : 'Tất cả sản phẩm')}</span>
      </div>
      <div className="row-between mb-24 wrap">
        <div>
          <h1 className="page-title">{f.keyword ? `Kết quả cho “${f.keyword}”` : catName || (f.onSale ? 'Sản phẩm đang khuyến mãi' : 'Tất cả sản phẩm')}</h1>
          <div className="muted small">{products.data ? `${products.data.length} sản phẩm` : 'Đang tải…'}</div>
        </div>
        <div className="row">
          <button className="btn btn-outline btn-sm" onClick={() => setShowFilter(!showFilter)}><Icon name="filter" size={16} /> Bộ lọc {activeCount > 0 && `(${activeCount})`}</button>
          <select className="select select-sm" style={{ width: 200 }} value={f.sort || 'newest'} onChange={(e) => set({ sort: e.target.value })}>
            <option value="newest">Mới nhất</option>
            <option value="price_asc">Giá tăng dần</option>
            <option value="price_desc">Giá giảm dần</option>
            <option value="discount">Giảm giá nhiều</option>
          </select>
        </div>
      </div>

      <div className="shop-layout" style={showFilter ? undefined : { gridTemplateColumns: '1fr' }}>
        {showFilter && (
          <aside className="card filter-panel">
            <div className="card-body" style={{ paddingTop: 4, paddingBottom: 4 }}>
              <div className="filter-group">
                <h4>Loại sản phẩm</h4>
                <div className="filter-list">
                  <label className="checkbox"><input type="radio" checked={!f.category} onChange={() => set({ category: '' })} /> Tất cả</label>
                  {cats.data?.map((c) => (
                    <label key={c.categoryId} className="checkbox"><input type="radio" checked={f.category === c.categoryId} onChange={() => set({ category: c.categoryId })} /> {c.categoryName}</label>
                  ))}
                </div>
              </div>
              <div className="filter-group">
                <h4>Khoảng giá</h4>
                <div className="filter-list">
                  {PRICE_RANGES.map(([min, max, label]) => (
                    <label key={label} className="checkbox"><input type="radio" checked={(f.minPrice || '') === min && (f.maxPrice || '') === max} onChange={() => set({ minPrice: min, maxPrice: max })} /> {label}</label>
                  ))}
                </div>
              </div>
              <div className="filter-group">
                <h4>Thương hiệu</h4>
                <select className="select select-sm" value={f.brand || ''} onChange={(e) => set({ brand: e.target.value })}>
                  <option value="">Tất cả thương hiệu</option>
                  {opts.data?.brands.map((b) => <option key={b}>{b}</option>)}
                </select>
              </div>
              <div className="filter-group">
                <h4>Màu sắc</h4>
                <div className="row wrap" style={{ gap: 8 }}>
                  {opts.data?.colors.map((c) => (
                    <span key={c.colorId} title={c.name} className={`swatch ${f.color === c.colorId ? 'active' : ''}`} style={{ background: c.colorId }} onClick={() => set({ color: f.color === c.colorId ? '' : c.colorId })} />
                  ))}
                </div>
              </div>
              <div className="filter-group">
                <h4>Kích thước</h4>
                <div className="chips">
                  {opts.data?.sizes.map((s) => <button key={s} className={`chip ${f.size === s ? 'active' : ''}`} onClick={() => set({ size: f.size === s ? '' : s })}>{s}</button>)}
                </div>
              </div>
              <div className="filter-group">
                <h4>Chất liệu</h4>
                <select className="select select-sm" value={f.material || ''} onChange={(e) => set({ material: e.target.value })}>
                  <option value="">Tất cả chất liệu</option>
                  {opts.data?.materials.map((m) => <option key={m}>{m}</option>)}
                </select>
              </div>
              <div className="filter-group">
                <label className="checkbox"><input type="checkbox" checked={!!f.onSale} onChange={(e) => set({ onSale: e.target.checked ? '1' : '' })} /> Chỉ sản phẩm đang giảm giá</label>
              </div>
              {activeCount > 0 && (
                <div className="filter-group"><button className="btn btn-outline btn-sm btn-block" onClick={() => navigate('/products' + buildQuery({ keyword: f.keyword }))}>Xóa bộ lọc</button></div>
              )}
            </div>
          </aside>
        )}
        <div>
          {products.loading ? <Spinner /> : !products.data.length ? (
            <div className="card"><Empty icon="search" title="Không tìm thấy sản phẩm phù hợp">Thử bỏ bớt bộ lọc hoặc tìm với từ khóa khác.</Empty></div>
          ) : (
            <>
              <div className={`product-grid ${showFilter ? 'cols-3' : ''}`}>{paged.items.map((p) => <ProductCard key={p.productId} p={p} />)}</div>
              <div className="mt-24"><Pager p={paged} /></div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
