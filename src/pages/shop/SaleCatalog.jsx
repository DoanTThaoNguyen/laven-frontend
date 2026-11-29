import { useQuery } from '@tanstack/react-query';
import { Link, buildQuery, navigate } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import { discountPercent } from '../../components/ProductCard.jsx';
import CatalogResults, { CatalogGrid } from './CatalogResults.jsx';
import { Empty, ErrorBox } from '../../components/ui.jsx';
import { getCategories, getProductsPage } from '../../services/productService.js';
import useCatalogProducts from './useCatalogProducts.js';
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
  return useQuery({
    queryKey: ['public', 'products', 'sale-shelves'],
    queryFn: async () => {
      const categories = await getCategories();
      const groups = new Map();
      for (const category of categories) {
        const group = catalogGroupForName(category.categoryName);
        const key = group?.key ?? category.categoryId;
        groups.set(key, { key, label: group?.label ?? category.categoryName });
      }
      const shelves = await Promise.all([...groups.values()].map(async (group) => ({ ...group,
        products: (await getProductsPage({ category: group.key, onSale: 1, sort: 'discount_percent', pageSize: 4 })).products,
      })));
      return shelves.filter((group) => group.products.length).sort((a, b) => a.label.localeCompare(b.label, 'vi'));
    },
    staleTime: 2 * 60 * 1000,
  });
}

function SaleLoading() {
  return <div className="product-grid" aria-busy="true" aria-label="Đang tải ưu đãi">
    {Array.from({ length: 4 }, (_, index) => <div className="store-placeholder" key={index} />)}
  </div>;
}

export function HomeSaleShelf() {
  const { data, isPending: loading, error } = useSaleProducts();
  const groups = data ?? [];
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
  const { data: categories } = useQuery({
    queryKey: ['public', 'categories'],
    queryFn: getCategories,
    staleTime: 5 * 60 * 1000,
  });
  const categoryFilters = [...primaryCategories, ...(categories ?? [])
    .filter(({ categoryId, categoryName }) => categoryId && categoryName && !catalogGroupForName(categoryName))
    .map(({ categoryId, categoryName }) => ({ key: categoryId, label: categoryName }))];
  const category = query.category ?? '';
  const level = levels.includes(Number(query.minDiscount)) ? Number(query.minDiscount) : 0;
  const sort = Object.hasOwn(sorters, query.sort) ? query.sort : 'discount';
  const filters = { category, minDiscount: level || '', sort: sort === 'discount' ? '' : sort };
  const result = useCatalogProducts({ category, onSale: 1, minDiscount: level, sort: sort === 'discount' ? 'discount_percent' : sort });
  const { products: matching, loading, error } = result;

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
      ? <CatalogResults key={JSON.stringify(filters)} {...result} saleBadge />
      : <Empty icon="tag" title="Không có sản phẩm phù hợp với ưu đãi đã chọn." />}
  </div>;
}
