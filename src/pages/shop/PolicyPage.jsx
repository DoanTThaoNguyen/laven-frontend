import { Link } from '../../router.jsx';
import { ErrorBox, Spinner, useAsync } from '../../components/ui.jsx';
import { getShipCosts } from '../../services/productService.js';
import { money } from '../../utils/format.js';

export default function PolicyPage() {
  const shipping = useAsync(getShipCosts, []);
  return (
    <div className="container page retail-policy">
      <div className="breadcrumb"><Link to="/">Trang chủ</Link><span aria-hidden="true">›</span><span>Chính sách</span></div>
      <header className="policy-heading"><h1 className="page-title">Chính sách mua hàng</h1><p>Thông tin về giao hàng, thanh toán và trả hàng tại Laven.</p></header>
      <div className="policy-grid">
      <section className="card card-body">
        <h2>Trả hàng trong 7 ngày</h2>
        <p>Liên hệ Laven trong vòng 7 ngày kể từ khi nhận hàng nếu sản phẩm có lỗi thuộc về nhà sản xuất hoặc cửa hàng.</p>
        <p className="mb-0">Hỗ trợ qua <a className="link" href="tel:19006868">1900 6868</a> hoặc <a className="link" href="mailto:hotro.laven@gmail.com">hotro.laven@gmail.com</a>.</p>
      </section>
      <section className="card card-body">
        <h2>Giao hàng toàn quốc</h2>
        <p>Phí vận chuyển được tính theo tỉnh / thành phố khi đặt hàng.</p>
        <details><summary>Xem phí vận chuyển theo khu vực</summary>
          {shipping.loading ? <Spinner /> : shipping.error ? <ErrorBox error={shipping.error} /> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Tỉnh / thành phố</th><th>Phí vận chuyển</th></tr></thead>
              <tbody>{shipping.data?.map(({ city, priceShip }) => <tr key={city}><td>{city}</td><td>{money(priceShip)}</td></tr>)}</tbody>
            </table></div>
          )}
        </details>
      </section>
      <section className="card card-body">
        <h2>Thanh toán</h2>
        <p className="mb-0">Chọn thanh toán khi nhận hàng (COD) hoặc chuyển khoản qua VietQR khi đặt hàng.</p>
      </section>
      </div>
    </div>
  );
}
