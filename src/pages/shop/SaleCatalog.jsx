import { Link, buildQuery, navigate } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import { discountPercent } from '../../components/ProductCard.jsx';
import CatalogResults, { CatalogGrid } from './CatalogResults.jsx';
import { Empty, ErrorBox, useAsync } from '../../components/ui.jsx';
import { getCategories, getProducts } from '../../services/productService.js';
import { catalogGroupForName } from '../../utils/catalogCategories.js';

const levels = [0, 15, 30, 50];
const primaryCategories = [
  { key: '', label: 'Tất cả' },
  { key: 'vali', label: 'Vali' },
  { key: 'balo', label: 'Balo' },
  { key: 'tui-xach', label: 'Túi xách' },
];
const sorters = {
  discount: (a, b) => discountPercent(b) - discountPercent(a),
  price_asc: (a, b) => a.finalPrice - b.finalPrice,
  price_desc: (a, b) => b.finalPrice - a.finalPrice,
};

function saleUrl(filters = {}) {
  return '/products' + buildQuery({ onSale: 1, ...filters });
}

function useSaleProducts() {
  return useAsync(() => getProducts({ onSale: 1 }), []);
}

function groupSales(products = []) {
  const groups = new Map();
  for (const product of products) {
    const group = catalogGroupForName(product.categoryName ?? '');
    const key = group?.key ?? product.categoryId;
    const label = group?.label ?? product.categoryName;
    if (!key || !label) continue;
    if (!groups.has(key)) groups.set(key, { key, label, products: [] });
    groups.get(key).products.push(product);
  }
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, 'vi'));
}

function SaleLoading() {
  return <div className="product-grid" aria-busy="true" aria-label="Đang tải ưu đãi">
    {Array.from({ length: 4 }, (_, index) => <div className="store-placeholder" key={index} />)}
  </div>;
}

export function HomeSaleShelf() {
  const { data, loading, error } = useSaleProducts();
  const groups = groupSales(data ?? []);
  if (!loading && !error && !groups.length) return null;
  return <section className="store-section home-sale">
    <div className="section-head">
      <h2 className="section-title mb-0"><Icon name="flame" size={28} /> Giảm giá cực sốc</h2>
      <Link className="store-link" to={saleUrl()}>Xem tất cả <Icon name="chevronRight" size={16} /></Link>
    </div>
    {loading ? <SaleLoading /> : error ? <ErrorBox error={error} /> : groups.map((group) => {
      const products = group.products.sort(sorters.discount);
      const maxDiscount = discountPercent(products[0]);
      return <section key={group.key} className="home-sale-group">
        <Link className="home-sale-banner" to={saleUrl({ category: group.key })}>
          <h3>{group.label} giảm giá</h3>
          {maxDiscount > 0 && <span>Giảm đến <strong>{maxDiscount}%</strong></span>}
          <Icon name="chevronRight" size={20} />
        </Link>
        <CatalogGrid products={products.slice(0, 4)} saleBadge />
      </section>;
    })}
  </section>;
}

export default function SaleCatalog({ query }) {
  const { data, loading, error } = useSaleProducts();
  const { data: categories } = useAsync(getCategories, []);
  const categoryFilters = [...primaryCategories, ...(categories ?? [])
    .filter(({ categoryId, categoryName }) => categoryId && categoryName && !catalogGroupForName(categoryName))
    .map(({ categoryId, categoryName }) => ({ key: categoryId, label: categoryName }))];
  const products = data ?? [];
  const groups = groupSales(products);
  const category = query.category ?? '';
  const level = levels.includes(Number(query.minDiscount)) ? Number(query.minDiscount) : 0;
  const sort = Object.hasOwn(sorters, query.sort) ? query.sort : 'discount';
  const filters = { category, minDiscount: level || '', sort: sort === 'discount' ? '' : sort };
  const selected = category
    ? (groups.find(({ key }) => key === category)?.products ?? products.filter((product) => product.categoryId === category))
    : products;
  const matching = selected.filter((product) => discountPercent(product) >= level).sort(sorters[sort]);

  return <div className="container sale-catalog">
    <div className="sale-heading"><Icon name="flame" size={32} /><h1>Đang giảm giá</h1></div>
    <div className="sale-controls">
      <nav className="sale-filters sale-category-filters" aria-label="Danh mục ưu đãi">
        {categoryFilters.map(({ key, label }) => (
          <Link key={key} to={saleUrl({ ...filters, category: key })} aria-current={category === key ? 'page' : undefined}>{label}</Link>
        ))}
      </nav>
      <nav className="sale-filters" aria-label="Mức giảm">
        {levels.map((value) => <Link key={value} to={saleUrl({ ...filters, minDiscount: value || '' })}
          aria-current={level === value ? 'page' : undefined}>{value ? `Giảm từ ${value}%` : 'Mọi mức giảm'}</Link>)}
      </nav>
      <label className="sale-sort">Sắp xếp
        <select className="select" value={sort} onChange={(event) => navigate(saleUrl({ ...filters, sort: event.target.value }))}>
          <option value="discount">Giảm nhiều nhất</option>
          <option value="price_asc">Giá thấp đến cao</option>
          <option value="price_desc">Giá cao đến thấp</option>
        </select>
      </label>
    </div>
    {loading ? <SaleLoading /> : error ? <ErrorBox error={error} /> : matching.length
      ? <CatalogResults key={JSON.stringify(filters)} products={matching} saleBadge />
      : <Empty icon="tag" title="Không có sản phẩm phù hợp với ưu đãi đã chọn." />}
  </div>;
}
