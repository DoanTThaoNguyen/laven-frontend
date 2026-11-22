import { Link } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import ProductCard from '../../components/ProductCard.jsx';
import ProductArt from '../../components/ProductArt.jsx';
import { useAsync, ErrorBox } from '../../components/ui.jsx';
import { getProducts, getFilterOptions } from '../../services/productService.js';

const categories = [
  { id: 'CAT001', name: 'Vali kéo', type: 'Vali', description: 'Xách tay và ký gửi', color: '#b49670' },
  { id: 'CAT002', name: 'Túi xách', type: 'Túi xách', description: 'Đi làm và đi chơi', color: '#785a45' },
  { id: 'CAT003', name: 'Balo', type: 'Balo', description: 'Laptop và du lịch', color: '#203755' },
];

const benefits = [
  ['shield', 'Hàng chính hãng', 'Bảo hành theo hãng'],
  ['truck', 'Giao hàng toàn quốc', 'Phí ship theo khu vực'],
  ['refresh', 'Trả hàng trong 7 ngày', 'Áp dụng theo chính sách'],
  ['card', 'Thanh toán linh hoạt', 'COD hoặc VietQR'],
];

function ProductShelf({ title, to, result, empty, featured = false }) {
  return (
    <section className={`store-section retail-shelf ${featured ? 'retail-shelf-sale' : ''}`}>
      <div className="section-head">
        <h2 className="section-title mb-0">{featured && <Icon name="tag" size={26} />}{title}</h2>
        <Link className="store-link" to={to}>Xem tất cả <Icon name="chevronRight" size={16} /></Link>
      </div>
      {result.loading ? (
        <div className="product-grid" aria-busy="true" aria-label="Đang tải sản phẩm">
          {Array.from({ length: 4 }, (_, index) => <div className="store-placeholder" key={index} />)}
        </div>
      ) : result.error ? <ErrorBox error={result.error} /> : result.data?.length ? (
        <div className="product-grid">{result.data.slice(0, 4).map((product) => <ProductCard key={product.productId} p={product} />)}</div>
      ) : <p className="muted">{empty}</p>}
    </section>
  );
}

export default function HomePage() {
  const sale = useAsync(() => getProducts({ onSale: 1, sort: 'discount' }), []);
  const newest = useAsync(() => getProducts({ sort: 'newest' }), []);
  const options = useAsync(() => getFilterOptions(), []);

  return (
    <div className="container storefront-home">
      <div className="campaign-grid">
        <section className="store-hero">
          <div className="store-hero-copy">
            <h1>Xách vali lên,<br />đi thôi.</h1>
            <p className="store-hero-description">Tìm vali xách tay và ký gửi cho chuyến đi sắp tới.</p>
            <Link className="btn store-hero-primary" to="/products?category=CAT001">Khám phá vali <Icon name="chevronRight" size={18} /></Link>
          </div>
        </section>
        <Link className="campaign-offer" to="/products?onSale=1">
          <Icon name="tag" size={26} />
          <div><h2>Ưu đãi<br /> hành lý</h2><span>Xem ưu đãi <Icon name="chevronRight" size={16} /></span></div>
        </Link>
      </div>

      <section className="store-section">
        <div className="section-head">
          <h2 className="section-title mb-0">Mua theo danh mục</h2>
          <Link className="store-link" to="/products">Tất cả sản phẩm <Icon name="chevronRight" size={16} /></Link>
        </div>
        <div className="store-categories">
          {categories.map(({ id, name, type, description, color }) => (
            <Link key={id} to={`/products?category=${id}`} className="store-category">
              <div className="store-category-art" aria-hidden="true"><ProductArt categoryName={type} color={color} /></div>
              <div className="store-category-copy"><h3>{name}</h3><p>{description}</p><Icon name="chevronRight" size={19} /></div>
            </Link>
          ))}
        </div>
      </section>

      <ProductShelf title="Đang giảm giá" to="/products?onSale=1" result={sale} empty="Hiện chưa có sản phẩm giảm giá." featured />
      <ProductShelf title="Hàng mới về" to="/products" result={newest} empty="Hiện chưa có sản phẩm mới." />

      {(options.error || options.data?.brands?.length > 0) && (
        <section className="store-section store-brands">
          <h2 className="section-title">Mua theo thương hiệu</h2>
          <ErrorBox error={options.error} />
          <div className="row wrap">
            {options.data?.brands?.map((brand) => (
              <Link className="btn btn-outline" to={`/products?brand=${encodeURIComponent(brand)}`} key={brand}>{brand}</Link>
            ))}
          </div>
        </section>
      )}
      <div className="store-benefits">
        {benefits.map(([icon, title, text]) => (
          <div className="store-benefit" key={title}>
            <Icon name={icon} size={24} />
            <div><strong>{title}</strong><span>{text}</span></div>
          </div>
        ))}
      </div>
    </div>
  );
}
