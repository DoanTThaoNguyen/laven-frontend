// [TV1] Trang chủ (Guest/Customer) – giới thiệu cửa hàng, danh mục, sản phẩm khuyến mãi, mới về.
import { Link, navigate } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import ProductCard from '../../components/ProductCard.jsx';
import ProductArt from '../../components/ProductArt.jsx';
import { useAsync, Spinner } from '../../components/ui.jsx';
import { getProducts, getFilterOptions } from '../../services/productService.js';

const CATS = [
  { id: 'CAT001', name: 'Vali', desc: 'Vali kéo 20 – 28 inch', color: '#16304F' },
  { id: 'CAT002', name: 'Túi xách', desc: 'Túi thời trang, đeo chéo, du lịch', color: '#8F6233' },
  { id: 'CAT003', name: 'Balo', desc: 'Balo laptop, du lịch, học tập', color: '#3D5A47' },
];

export default function HomePage() {
  const sale = useAsync(() => getProducts({ onSale: 1, sort: 'discount' }), []);
  const latest = useAsync(() => getProducts({ sort: 'newest' }), []);
  const opts = useAsync(() => getFilterOptions(), []);

  return (
    <>
      <section className="hero">
        <div className="container">
          <div>
            <div className="eyebrow">Bộ sưu tập Thu – Đông 2026</div>
            <h1>Hành trình nào<br />cũng cần một <em>người bạn đồng hành</em></h1>
            <p>Vali, túi xách và balo chính hãng từ Samsonite, American Tourister, Herschel… Chọn đúng màu, đúng kích thước, giao tận nơi trên toàn quốc.</p>
            <div className="row wrap">
              <button className="btn btn-accent btn-lg" onClick={() => navigate('/products')}>Mua sắm ngay <Icon name="chevronRight" size={18} /></button>
              <button className="btn btn-outline btn-lg" onClick={() => navigate('/products?onSale=1')}>Xem khuyến mãi</button>
            </div>
            <div className="hero-stats">
              <div><b>{latest.data?.length ?? '—'}+</b><span>mẫu đang bán</span></div>
              <div><b>{opts.data?.brands.length ?? '—'}</b><span>thương hiệu</span></div>
              <div><b>34</b><span>tỉnh thành giao hàng</span></div>
            </div>
          </div>
          <div className="hero-visual">
            <div className="hv" style={{ width: 250, height: 300, right: 170, top: 10 }}><ProductArt categoryName="Vali" color="#C8963E" /></div>
            <div className="hv" style={{ width: 200, height: 220, right: 0, top: 0 }}><ProductArt categoryName="Túi xách" color="#7A1F2B" index={2} /></div>
            <div className="hv" style={{ width: 210, height: 200, right: 20, top: 200 }}><ProductArt categoryName="Balo" color="#2B3A55" index={1} /></div>
          </div>
        </div>
      </section>

      <section className="usp">
        <div className="container">
          {[
            ['shield', 'Chính hãng 100%', 'Bảo hành theo hãng'],
            ['truck', 'Giao toàn quốc', '34 tỉnh/thành, phí theo khu vực'],
            ['refresh', 'Trả hàng 7 ngày', 'Khi lỗi thuộc về cửa hàng'],
            ['card', 'COD hoặc VietQR', 'Thanh toán linh hoạt'],
          ].map(([icon, b, s]) => (
            <div className="usp-item" key={b}>
              <div className="usp-icon"><Icon name={icon} /></div>
              <div><b>{b}</b><span>{s}</span></div>
            </div>
          ))}
        </div>
      </section>

      <div className="container">
        <section className="section">
          <div className="section-head">
            <div><div className="eyebrow">Danh mục</div><h2 className="section-title mb-0">Mua sắm theo nhu cầu</h2></div>
          </div>
          <div className="cat-tiles">
            {CATS.map((c, i) => (
              <div key={c.id} className="cat-tile" onClick={() => navigate(`/products?category=${c.id}`)}>
                <div className="cat-art"><ProductArt categoryName={c.name} color={c.color} index={i} /></div>
                <div className="cat-info">
                  <h3>{c.name}</h3>
                  <div className="small" style={{ opacity: .85 }}>{c.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="section">
          <div className="section-head">
            <div><div className="eyebrow">Ưu đãi</div><h2 className="section-title mb-0">Đang giảm giá</h2></div>
            <Link to="/products?onSale=1" className="link">Xem tất cả <Icon name="chevronRight" size={14} /></Link>
          </div>
          {sale.loading ? <Spinner /> : sale.data?.length ? (
            <div className="product-grid">{sale.data.slice(0, 8).map((p) => <ProductCard key={p.productId} p={p} />)}</div>
          ) : <p className="muted">Hiện chưa có chương trình khuyến mãi sản phẩm.</p>}
        </section>

        <section className="section">
          <div className="promo-banner">
            <div>
              <div className="eyebrow">Mã giảm giá</div>
              <h2 className="section-title" style={{ fontSize: 26 }}>Nhập mã khi thanh toán để được giảm thêm</h2>
              <p className="muted mb-0">Mỗi đơn dùng tối đa 1 mã giảm đơn hàng và 1 mã giảm phí vận chuyển.</p>
            </div>
            <div className="row wrap">
              <span className="code-pill">GIAM100K</span>
              <span className="code-pill">FREESHIP</span>
              <span className="code-pill">SHIP20K</span>
            </div>
          </div>
        </section>

        <section className="section">
          <div className="section-head">
            <div><div className="eyebrow">Mới về</div><h2 className="section-title mb-0">Sản phẩm mới nhất</h2></div>
            <Link to="/products" className="link">Xem tất cả <Icon name="chevronRight" size={14} /></Link>
          </div>
          {latest.loading ? <Spinner /> : (
            <div className="product-grid">{latest.data.slice(0, 8).map((p) => <ProductCard key={p.productId} p={p} />)}</div>
          )}
        </section>

        <section className="section">
          <div className="section-head"><div><div className="eyebrow">Thương hiệu</div><h2 className="section-title mb-0">Đối tác chính hãng</h2></div></div>
          <div className="brand-strip">
            {opts.data?.brands.map((b) => <div key={b} className="brand-pill" onClick={() => navigate(`/products?brand=${encodeURIComponent(b)}`)}>{b}</div>)}
          </div>
        </section>
      </div>
    </>
  );
}
