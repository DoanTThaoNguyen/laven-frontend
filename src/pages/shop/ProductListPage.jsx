import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, navigate, buildQuery } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import ProductCard from '../../components/ProductCard.jsx';
import CatalogFilterDrawer from './CatalogFilterDrawer.jsx';
import { useAsync, Empty, ErrorBox, usePaged, Pager } from '../../components/ui.jsx';
import { getProducts, getCategories, getFilterOptions } from '../../services/productService.js';
import { resolveCatalogCategory } from '../../utils/catalogCategories.js';

const priceRanges = [
  ['', '', 'Tất cả mức giá'],
  ['0', '999999', 'Dưới 1 triệu'],
  ['1000000', '1999999', '1 – 2 triệu'],
  ['2000000', '2999999', '2 – 3 triệu'],
  ['3000000', '5000000', '3 – 5 triệu'],
  ['5000001', '', 'Trên 5 triệu'],
];

const extraFilters = [
  ['size', 'Kích thước', 'sizes'],
  ['warranty', 'Bảo hành', 'warranties'],
  ['waterResistance', 'Chống nước', 'waterResistances'],
  ['wheel', 'Bánh xe', 'wheels'],
  ['zipper', 'Khóa kéo', 'zippers'],
];
const emptyFilters = {
  minPrice: '', maxPrice: '', brand: '', color: '', material: '', onSale: '',
  ...Object.fromEntries(extraFilters.map(([key]) => [key, ''])),
};

function QuickPrice({ group, value, onSelect }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const button = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (event) => { if (!root.current?.contains(event.target)) setOpen(false); };
    const escape = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div className="quick-price" ref={root}>
      <button ref={button} type="button" className={`btn btn-outline ${open || value !== group.empty ? 'catalog-quick-active' : ''}`}
        aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        Giá <Icon name="chevronDown" size={15} />
      </button>
      {open && <div className="quick-price-menu" id={id} role="group" aria-label="Khoảng giá">
        {group.choices.map(([choice, label]) => (
          <label className="quick-price-option" key={choice}>
            <input name={id} type="radio" checked={value === choice} onChange={() => {
              setOpen(false);
              button.current?.focus();
              onSelect(group.toPatch(choice));
            }} /><span>{label}</span>
          </label>
        ))}
      </div>}
    </div>
  );
}

function createFilter(id, label, entries) {
  return {
    id, label, empty: '', choices: [['', 'Tất cả'], ...entries],
    getValue: (values) => values[id],
    toPatch: (value) => ({ [id]: value }),
  };
}

export default function ProductListPage({ query }) {
  const set = (patch) => navigate('/products' + buildQuery({ ...productQuery, ...patch }));
  const { type, ...productQuery } = query;
  const queryKey = JSON.stringify(productQuery);
  const products = useAsync(() => getProducts(productQuery), [queryKey]);
  const categories = useAsync(getCategories, []);
  const options = useAsync(getFilterOptions, []);
  const [showFilter, setShowFilter] = useState(false);
  const { name: categoryName } = resolveCatalogCategory(query.category, categories.data ?? []);
  const visibleProducts = products.data;
  const paged = usePaged(visibleProducts, 12, JSON.stringify(query));
  const title = query.keyword ? `Kết quả cho “${query.keyword}”`
    : categoryName || (query.onSale ? 'Sản phẩm đang khuyến mãi' : 'Tất cả sản phẩm');
  const priceKey = `${query.minPrice ?? ''}:${query.maxPrice ?? ''}`;
  const currentPrice = priceRanges.find(([min, max]) => `${min}:${max}` === priceKey);
  const choices = (values) => (values ?? []).map((value) => [value, value]);
  const priceFilter = {
    id: 'price', label: 'Giá', empty: ':',
    choices: [...priceRanges.map(([min, max, label]) => [`${min}:${max}`, label]), ...(!currentPrice ? [[priceKey, 'Khoảng giá tùy chọn']] : [])],
    getValue: (values) => `${values.minPrice}:${values.maxPrice}`,
    toPatch: (value) => {
      const [minPrice, maxPrice] = value.split(':');
      return { minPrice, maxPrice };
    },
  };
  const groups = [
    priceFilter,
    createFilter('brand', 'Thương hiệu', choices(options.data?.brands)),
    createFilter('color', 'Màu sắc', (options.data?.colors ?? []).map(({ colorId, name }) => [colorId, name])),
    createFilter('material', 'Chất liệu', choices(options.data?.materials)),
    ...extraFilters.filter(([key, , optionKey]) => query[key] || options.data?.[optionKey]?.length)
      .map(([key, label, optionKey]) => createFilter(key, label, choices(options.data?.[optionKey]))),
  ];
  const filters = Object.fromEntries(Object.keys(emptyFilters).map((key) => [key, query[key] || '']));
  const countProducts = useCallback(async (draft) => {
    const params = { ...JSON.parse(queryKey), ...draft };
    const list = await getProducts(Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '')));
    return list.length;
  }, [queryKey]);
  const activeFilters = [
    [query.brand, { brand: '' }],
    [options.data?.colors?.find((color) => color.colorId === query.color)?.name ?? query.color, { color: '' }],
    [query.material, { material: '' }],
    ...extraFilters.map(([key]) => [query[key], { [key]: '' }]),
    [(query.minPrice || query.maxPrice) && (currentPrice?.[2] || 'Khoảng giá tùy chọn'), { minPrice: '', maxPrice: '' }],
    [query.onSale && 'Đang giảm giá', { onSale: '' }],
  ].filter(([value]) => Boolean(value));
  const drawerFilterCount = activeFilters.length;

  return (
    <div className="container page retail-catalog">
      <div className="breadcrumb">
        <Link to="/">Trang chủ</Link> <Icon name="chevronRight" size={14} /> <span>{categoryName || 'Sản phẩm'}</span>
      </div>
      <div className="catalog-heading">
        <div className="catalog-title-row">
          <h1 className="page-title">{title}</h1>
          <span role="status">{products.loading ? 'Đang tìm sản phẩm…' : `${visibleProducts?.length ?? 0} sản phẩm`}</span>
        </div>
      </div>
      <div className="catalog-toolbar">
        <div className="row catalog-tools">
          <button className="btn btn-outline catalog-filter-button" type="button" aria-haspopup="dialog" onClick={() => setShowFilter(true)}>
            <Icon name="filter" size={17} /> Bộ lọc {drawerFilterCount > 0 && <span className="catalog-filter-count">{drawerFilterCount}</span>}
          </button>
          <QuickPrice key={query.category} group={priceFilter} value={priceKey} onSelect={set} />
        </div>
        <select className="select catalog-sort" aria-label="Sắp xếp sản phẩm" value={query.sort || 'newest'} onChange={(event) => set({ sort: event.target.value })}>
            <option value="newest">Mới nhất</option>
            <option value="price_asc">Giá tăng dần</option>
            <option value="price_desc">Giá giảm dần</option>
            <option value="discount">Giảm giá nhiều</option>
        </select>
      </div>
      {showFilter && (
        <CatalogFilterDrawer key={JSON.stringify(query)} groups={groups} filters={filters} emptyFilters={emptyFilters}
          count={products.loading ? null : visibleProducts?.length} countProducts={countProducts} optionsError={options.error}
          onDismiss={() => setShowFilter(false)}
          onApply={(draft) => { setShowFilter(false); set(draft); }} />
      )}
      {activeFilters.length > 0 && (
        <div className="catalog-applied">
          {activeFilters.map(([label, patch]) => (
            <button key={Object.keys(patch)[0]} type="button" className="catalog-applied-chip" onClick={() => set(patch)} aria-label={`Bỏ bộ lọc ${label}`}>
              <span>{label}</span><Icon name="x" size={12} />
            </button>
          ))}
          <Link className="catalog-applied-clear" to={'/products' + buildQuery({ category: query.category, keyword: query.keyword, sort: query.sort })}>Xóa tất cả</Link>
        </div>
      )}
      {products.loading ? (
        <div className="product-grid" aria-busy="true">{Array.from({ length: 8 }, (_, index) => <div className="store-placeholder" key={index} />)}</div>
      ) : products.error ? <ErrorBox error={products.error} /> : !visibleProducts?.length ? (
        <div className="card"><Empty icon="search" title="Không tìm thấy sản phẩm phù hợp">
          Thử bỏ bớt bộ lọc hoặc tìm với từ khóa khác.
        </Empty></div>
      ) : (
        <>
          <div className="product-grid">{paged.items.map((product) => <ProductCard key={product.productId} p={product} />)}</div>
          <div className="mt-24"><Pager p={paged} /></div>
        </>
      )}
    </div>
  );
}
