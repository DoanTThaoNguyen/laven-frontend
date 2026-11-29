import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, navigate, buildQuery } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import CatalogResults from './CatalogResults.jsx';
import useCatalogProducts from './useCatalogProducts.js';
import CatalogFilterDrawer from './CatalogFilterDrawer.jsx';
import SaleCatalog from './SaleCatalog.jsx';
import { Empty, ErrorBox } from '../../components/ui.jsx';
import { getProductsPage, getCategories, getFilterOptions } from '../../services/productService.js';
import { resolveCatalogCategory } from '../../utils/catalogCategories.js';
import { money } from '../../utils/format.js';
import { encodeFilterValues, filterValues } from '../../utils/catalogFilterValues.js';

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
  minPrice: '', maxPrice: '', brand: '', color: '', material: '', onSale: '', comingSoon: '',
  ...Object.fromEntries(extraFilters.map(([key]) => [key, ''])),
};

const PRICE_STEP = 50_000;

function PriceSlider({ value, maxCatalogPrice, onApply }) {
  const [appliedMin, appliedMax] = value.split(':');
  const upper = Math.ceil(Math.max(PRICE_STEP, maxCatalogPrice || 10_000_000,
    Number(appliedMin) || 0, Number(appliedMax) || 0) / PRICE_STEP) * PRICE_STEP;
  const initialMin = Math.floor(Math.max(0, Number(appliedMin) || 0) / PRICE_STEP) * PRICE_STEP;
  const initialMax = appliedMax === '' ? upper : Math.ceil(Math.max(0, Number(appliedMax) || 0) / PRICE_STEP) * PRICE_STEP;
  const [draft, setDraft] = useState(null);
  const [min, max] = draft ?? [initialMin, initialMax];
  const apply = () => {
    const minPrice = min === initialMin ? appliedMin : min ? String(min) : '';
    const maxPrice = max === initialMax ? appliedMax : max === upper ? '' : String(max);
    onApply(maxPrice !== '' && Number(minPrice) > Number(maxPrice)
      ? { minPrice: String(min), maxPrice: String(max) }
      : { minPrice, maxPrice });
  };

  return <div className="quick-price-slider" role="group" aria-label="Chọn khoảng giá">
    <div className="quick-price-values"><span>{money(min)}</span><span>{money(max)}</span></div>
    <div className="quick-price-track" style={{ '--price-start': `${min / upper * 100}%`, '--price-end': `${max / upper * 100}%` }}>
      <input type="range" min={0} max={upper} step={PRICE_STEP} value={min} aria-label="Giá thấp nhất" aria-valuetext={money(min)}
        onChange={(event) => setDraft([Math.min(Number(event.target.value), max), max])} />
      <input type="range" min={0} max={upper} step={PRICE_STEP} value={max} aria-label="Giá cao nhất" aria-valuetext={money(max)}
        onChange={(event) => setDraft([min, Math.max(Number(event.target.value), min)])} />
    </div>
    <button type="button" className="btn btn-primary btn-sm" disabled={min === initialMin && max === initialMax} onClick={apply}>
      Áp dụng
    </button>
  </div>;
}

function QuickPrice({ group, value, maxCatalogPrice, onSelect }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const button = useRef(null);
  const id = useId();
  const select = (patch) => {
    setOpen(false);
    button.current?.focus();
    onSelect(patch);
  };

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
        <PriceSlider key={`${value}:${maxCatalogPrice ?? ''}`} value={value} maxCatalogPrice={maxCatalogPrice} onApply={select} />
        <div className="quick-price-caption">Các mức giá phổ biến</div>
        {group.choices.map(([choice, label]) => (
          <label className="quick-price-option" key={choice}>
            <input name={id} type="radio" checked={value === choice} onChange={() => select(group.toPatch(choice))} /><span>{label}</span>
          </label>
        ))}
      </div>}
    </div>
  );
}

function createFilter(id, label, entries) {
  return {
    id, label, multiple: true, choices: entries,
    getValue: (values) => filterValues(values[id]),
    toPatch: (values) => ({ [id]: encodeFilterValues(values) }),
  };
}

export default function ProductListPage({ query }) {
  const hasCatalogFilters = Object.entries(query).some(([key, value]) => value
    && !['onSale', 'category', 'minDiscount', 'sort'].includes(key));
  return query.onSale && !hasCatalogFilters ? <SaleCatalog query={query} /> : <StandardProductList query={query} />;
}

function StandardProductList({ query }) {
  const set = (patch) => navigate('/products' + buildQuery({ ...productQuery, ...patch }));
  const { type, ...productQuery } = query;
  const queryKey = JSON.stringify(productQuery);
  const products = useCatalogProducts(productQuery);
  const categories = useQuery({
    queryKey: ['public', 'categories'],
    queryFn: getCategories,
    staleTime: 5 * 60 * 1000,
  });
  const options = useQuery({
    queryKey: ['public', 'filter-options'],
    queryFn: getFilterOptions,
    staleTime: 5 * 60 * 1000,
  });
  const [showFilter, setShowFilter] = useState(false);
  const { name: categoryName } = resolveCatalogCategory(query.category, categories.data ?? []);
  const visibleProducts = products.products;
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
    const page = await getProductsPage({ ...Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '')), pageSize: 1 });
    return page.total;
  }, [queryKey]);
  const activeFilters = [
    ...groups.filter((group) => group.multiple).flatMap((group) => {
      const values = group.getValue(filters);
      return values.map((value) => [group.choices.find(([key]) => key === value)?.[1] ?? value,
        group.toPatch(values.filter((item) => item !== value)), `${group.id}:${value}`]);
    }),
    [(query.minPrice || query.maxPrice) && (currentPrice?.[2] || 'Khoảng giá tùy chọn'), { minPrice: '', maxPrice: '' }],
    [query.onSale && 'Đang giảm giá', { onSale: '' }],
    [query.comingSoon && 'Sắp ra mắt', { comingSoon: '' }],
  ].filter(([value]) => Boolean(value));
  const drawerFilterCount = activeFilters.length;

  return (
    <div className="container page retail-catalog">
      <div className="breadcrumb">
        <Link to="/">Trang chủ</Link> <Icon name="chevronRight" size={14} /> <span>{categoryName || 'Sản phẩm'}</span>
      </div>
      {(!query.category || query.keyword) && <div className="catalog-heading">
        <div className="catalog-title-row">
          <h1 className="page-title">{title}</h1>
          <span role="status">{products.loading ? 'Đang tìm sản phẩm…' : `${products.total ?? 0} sản phẩm`}</span>
        </div>
      </div>}
      <div className="catalog-toolbar">
        <div className="row catalog-tools">
          <button className="btn btn-outline catalog-filter-button" type="button" aria-haspopup="dialog" onClick={() => setShowFilter(true)}>
            <Icon name="filter" size={17} /> Bộ lọc {drawerFilterCount > 0 && <span className="catalog-filter-count">{drawerFilterCount}</span>}
          </button>
          <QuickPrice key={query.category} group={priceFilter} value={priceKey} maxCatalogPrice={options.data?.maxCatalogPrice} onSelect={set} />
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
          count={products.loading ? null : products.total} countProducts={countProducts} optionsError={options.error}
          onDismiss={() => setShowFilter(false)}
          onApply={(draft) => { setShowFilter(false); set(draft); }} />
      )}
      {activeFilters.length > 0 && (
        <div className="catalog-applied">
          {activeFilters.map(([label, patch, key]) => (
            <button key={key ?? Object.keys(patch)[0]} type="button" className="catalog-applied-chip" onClick={() => set(patch)} aria-label={`Bỏ bộ lọc ${label}`}>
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
        <CatalogResults key={queryKey} {...products} />
      )}
    </div>
  );
}
