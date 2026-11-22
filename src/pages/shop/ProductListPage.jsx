import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, navigate, buildQuery } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import ProductCard from '../../components/ProductCard.jsx';
import CatalogFilterDrawer from './CatalogFilterDrawer.jsx';
import { useAsync, Empty, ErrorBox, usePaged, Pager } from '../../components/ui.jsx';
import { getProducts, getCategories, getFilterOptions } from '../../services/productService.js';

const priceRanges = [
  ['', '', 'Tất cả mức giá'],
  ['0', '999999', 'Dưới 1 triệu'],
  ['1000000', '1999999', '1 – 2 triệu'],
  ['2000000', '2999999', '2 – 3 triệu'],
  ['3000000', '5000000', '3 – 5 triệu'],
  ['5000001', '', 'Trên 5 triệu'],
];

const emptyFilters = { minPrice: '', maxPrice: '', brand: '', color: '', material: '', onSale: '' };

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

const categorySuggestions = {
  CAT001: [
    { label: 'Vali khóa khung', type: 'khoa-khung', match: /\b(khoa khung|frame)\b/ },
    { label: 'Vali kéo nhựa dẻo', type: 'nhua-deo', match: /\b(nhua deo|nhua pp|nhua curv|polypropylene)\b/ },
    { label: 'Vali kéo nhựa cứng', type: 'nhua-cung', match: /\b(nhua cung|nhua pc|nhua abs|polycarbonate)\b/ },
    { label: 'Vali kéo chống rạch', type: 'chong-rach', match: /\bchong rach\b/ },
    { label: 'Vali kéo vải', type: 'vali-vai', match: /\b(vai|fabric|textile)\b/ },
    { label: 'Vali theo bộ', type: 'vali-theo-bo', match: /\b(combo|theo bo|luggage set|bo vali|set vali)\b/ },
    { label: 'Vali kéo trẻ em', type: 'vali-tre-em', match: /\b(tre em|thieu nhi|kids?|junior)\b/ },
  ],
  CAT002: [
    { label: 'Túi đeo chéo', type: 'deo-cheo', match: /\b(cross[ -]?body|messenger|sling|deo cheo)\b/ },
    { label: 'Túi tote', type: 'tote', match: /\btote\b/ },
    { label: 'Túi laptop', type: 'laptop', match: /\blaptop\b/ },
    { label: 'Túi trống', type: 'tui-trong', match: /\b(duff[el]{2}|tui trong)\b/ },
    { label: 'Túi đeo vai', type: 'deo-vai', match: /\b(shoulder|hobo|deo vai)\b/ },
    { label: 'Túi bao tử', type: 'bao-tu', match: /\b(belt bag|hip|waist bag|bao tu)\b/ },
  ],
  CAT003: [
    { label: 'Balo laptop', type: 'balo-laptop', match: /\b(laptop|notebook|guardit|borealis|router|ecodiver)\b/ },
    { label: 'Balo học sinh', type: 'balo-hoc-sinh', match: /\b(hoc sinh|di hoc|school|heritage|settlement|classic xl)\b/ },
    { label: 'Balo du lịch - dã ngoại', type: 'balo-du-lich', match: /\b(du lich|da ngoai|travel|hiking|ecodiver)\b/, qualifies: (product) => product.variants?.some((variant) => Number(variant.capacity) >= 28) },
    { label: 'Balo mẹ và bé', type: 'balo-me-va-be', match: /\b(me (?:va )?be|bim sua|diaper|maternity)\b/ },
    { label: 'Balo trẻ em', type: 'balo-tre-em', match: /\b(tre em|thieu nhi|kids?|junior|mam non)\b/ },
  ],
};

function searchableDetails(product) {
  return [product.productName || product.displayName, product.description, product.material, product.zipper]
    .filter(Boolean).join(' ').toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
}

function byType(products, selectedType) {
  return selectedType
    ? products?.filter((product) => selectedType.match.test(searchableDetails(product)) || selectedType.qualifies?.(product))
    : products;
}

export default function ProductListPage({ query }) {
  const set = (patch) => navigate('/products' + buildQuery({ ...query, ...patch }));
  const { type, ...productQuery } = query;
  const queryKey = JSON.stringify(productQuery);
  const products = useAsync(() => getProducts(productQuery), [queryKey]);
  const categories = useAsync(getCategories, []);
  const options = useAsync(getFilterOptions, []);
  const [showFilter, setShowFilter] = useState(false);
  const currentCategory = categories.data?.find((category) => category.categoryId === query.category);
  const suggestions = categorySuggestions[query.category] ?? [];
  const selectedType = suggestions.find((item) => item.type && item.type === type);
  const visibleProducts = byType(products.data, selectedType);
  const paged = usePaged(visibleProducts, 12, JSON.stringify(query));
  const title = query.keyword ? `Kết quả cho “${query.keyword}”`
    : currentCategory?.categoryName || (query.onSale ? 'Sản phẩm đang khuyến mãi' : 'Tất cả sản phẩm');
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
  ];
  const filters = Object.fromEntries(Object.keys(emptyFilters).map((key) => [key, query[key] || '']));
  const countProducts = useCallback(async (draft) => {
    const params = { ...JSON.parse(queryKey), ...draft };
    const list = await getProducts(Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '')));
    return byType(list, selectedType)?.length ?? 0;
  }, [queryKey, selectedType]);
  const activeFilters = [
    [query.brand, { brand: '' }],
    [options.data?.colors?.find((color) => color.colorId === query.color)?.name ?? query.color, { color: '' }],
    [query.material, { material: '' }],
    [selectedType?.label, { type: '' }],
    [(query.minPrice || query.maxPrice) && (currentPrice?.[2] || 'Khoảng giá tùy chọn'), { minPrice: '', maxPrice: '' }],
    [query.onSale && 'Đang giảm giá', { onSale: '' }],
  ].filter(([value]) => Boolean(value));
  const drawerFilterCount = activeFilters.length - Number(!!selectedType);

  function suggestionLink(patch) {
    return '/products' + buildQuery({ ...query, ...patch });
  }

  return (
    <div className="container page retail-catalog">
      <div className="breadcrumb">
        <Link to="/">Trang chủ</Link> <Icon name="chevronRight" size={14} /> <span>{currentCategory?.categoryName || 'Sản phẩm'}</span>
      </div>
      <div className="catalog-heading">
        <div className="catalog-title-row">
          <h1 className="page-title">{title}</h1>
          <span role="status">{products.loading ? 'Đang tìm sản phẩm…' : `${visibleProducts?.length ?? 0} sản phẩm`}</span>
        </div>
        {currentCategory && suggestions.length > 0 && (
          <nav className="catalog-tabs" aria-label={`Nhóm ${currentCategory.categoryName.toLocaleLowerCase('vi')}`}>
            <Link to={suggestionLink({ type: '', size: '' })}
              aria-current={!selectedType && !query.size ? 'page' : undefined}>
              Tất cả {currentCategory.categoryName.toLocaleLowerCase('vi')}
            </Link>
            {suggestions.map((item) => (
              <Link key={item.type} to={suggestionLink({ type: item.type, size: '' })}
                aria-current={selectedType === item ? 'page' : undefined}>
                {item.label}
              </Link>
            ))}
          </nav>
        )}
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
          {selectedType ? <Link className="store-link" to={suggestionLink({ type: '' })}>Xem các sản phẩm khác trong danh mục</Link>
            : 'Thử bỏ bớt bộ lọc hoặc tìm với từ khóa khác.'}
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
