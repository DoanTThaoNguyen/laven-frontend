import { useQuery } from '@tanstack/react-query';
import { Link } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import { HomeSaleShelf } from './SaleCatalog.jsx';
import FeaturedShowroom from './FeaturedShowroom.jsx';
import { ProductImage } from '../../components/ui.jsx';
import { getCategories } from '../../services/productService.js';
import { catalogGroupForName } from '../../utils/catalogCategories.js';

const categories = [
  { id: 'vali', name: 'Vali kéo', type: 'Vali', description: 'Xách tay và ký gửi', color: '#b49670' },
  { id: 'tui-xach', name: 'Túi xách', type: 'Túi xách', description: 'Đi làm và đi chơi', color: '#785a45' },
  { id: 'balo', name: 'Balo', type: 'Balo', description: 'Laptop và du lịch', color: '#203755' },
];

const benefits = [
  ['shield', 'Hàng chính hãng', 'Bảo hành theo hãng'],
  ['truck', 'Giao hàng toàn quốc', 'Phí ship theo khu vực'],
  ['refresh', 'Trả hàng trong 7 ngày', 'Áp dụng theo chính sách'],
  ['card', 'Thanh toán linh hoạt', 'COD hoặc VietQR'],
];

export default function HomePage() {
  const categoryData = useQuery({
    queryKey: ['public', 'categories'],
    queryFn: getCategories,
    staleTime: 5 * 60 * 1000,
  });

  return (
    <div className="container storefront-home">
      <div className="campaign-grid">
        <section className="store-hero">
          <div className="store-hero-copy">
            <h1>Xách vali lên,<br />đi thôi.</h1>
            <p className="store-hero-description">Tìm vali xách tay và ký gửi cho chuyến đi sắp tới.</p>
            <Link className="btn store-hero-primary" to="/products?category=vali">Khám phá vali <Icon name="chevronRight" size={18} /></Link>
          </div>
        </section>
        <Link className="campaign-offer" to="/products?onSale=1">
          <Icon name="tag" size={26} />
          <div><h2>Ưu đãi<br /> hành lý</h2><span>Xem ưu đãi <Icon name="chevronRight" size={16} /></span></div>
        </Link>
      </div>

      <section className="store-section">
        <div className="section-head">
          <h2 className="section-title mb-0">Có phải bạn đang tìm ?</h2>
          <Link className="store-link" to="/products">Tất cả sản phẩm <Icon name="chevronRight" size={16} /></Link>
        </div>
        <div className="store-categories">
          {categories.map(({ id, name, type, description, color }) => (
            <Link key={id} to={`/products?category=${id}`} className="store-category">
              <div className="store-category-art" aria-hidden="true"><ProductImage color={color} product={{
                categoryName: type,
                imageUrl: (categoryData.data ?? []).find((category) => category.imageUrl
                  && catalogGroupForName(category.categoryName)?.key === id)?.imageUrl,
              }} /></div>
              <div className="store-category-copy"><h3>{name}</h3><p>{description}</p><Icon name="chevronRight" size={19} /></div>
            </Link>
          ))}
        </div>
      </section>

      <FeaturedShowroom />
      <HomeSaleShelf />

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
