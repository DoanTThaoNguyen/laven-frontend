import { Link } from '../../router.jsx';
import { ErrorBox, Spinner, useAsync } from '../../components/ui.jsx';
import { getShipCosts } from '../../services/productService.js';
import { money } from '../../utils/format.js';

// Nội dung theo mục "d. Quy định" – tài liệu phân tích thiết kế LAVEN v3
const SECTIONS = [
  ['Đặt hàng', [
    'Mỗi đơn mua tối đa số lượng quy định cho từng kích thước và màu (mặc định 5 sản phẩm).',
    'Giá sản phẩm được giữ nguyên theo thời điểm đặt hàng.',
    'Mỗi đơn dùng tối đa một mã giảm đơn hàng và một mã giảm phí vận chuyển. Mỗi mã chỉ dùng một lần cho mỗi tài khoản, kể cả khi đơn bị hủy hoặc trả hàng.',
  ]],
  ['Thanh toán', [
    'Thanh toán khi nhận hàng (COD) hoặc chuyển khoản qua mã VietQR.',
    'Khi chuyển khoản, vui lòng chuyển đúng số tiền và ghi nội dung là mã đơn hàng để hệ thống tự xác nhận.',
  ]],
  ['Hủy đơn', [
    'Bạn có thể hủy đơn khi đơn còn ở trạng thái Chờ xác nhận và không đang chờ cửa hàng xác nhận chuyển khoản.',
    'Đơn đã thanh toán sẽ được hoàn lại toàn bộ số tiền.',
    'Nếu cửa hàng hủy đơn, bạn được tặng mã bồi thường trị giá 10% đơn hàng, dùng trong 1 tháng.',
  ]],
  ['Trả hàng trong 7 ngày', [
    'Gửi yêu cầu trong 7 ngày kể từ khi đơn hàng hoàn thành. Mỗi đơn chỉ được gửi một yêu cầu.',
    'Chỉ nhận trả hàng khi lỗi thuộc về cửa hàng: không đúng mô tả, lỗi nhà sản xuất, gửi sai sản phẩm hoặc không nhận được hàng. Không nhận trả hàng do đổi ý.',
    'Yêu cầu cần mô tả lỗi và ít nhất một video kiểm hàng (MP4 hoặc MOV, dưới 100 MB). Trường hợp không nhận được hàng thì không cần video.',
    'Sau khi yêu cầu được duyệt, vui lòng gửi hàng về trong 7 ngày. Laven chịu phí vận chuyển chiều về.',
    'Đơn thanh toán khi nhận hàng cần cung cấp tài khoản ngân hàng để nhận tiền hoàn.',
  ]],
  ['Giao hàng không thành công', [
    'Đơn đã thanh toán sẽ được hoàn 100% giá trị khi giao hàng không thành công.',
    'Tài khoản có 5 đơn giao không thành công sẽ bị tạm khóa.',
  ]],
];

export default function PolicyPage() {
  const shipping = useAsync(getShipCosts, []);
  return (
    <div className="container page retail-policy">
      <div className="breadcrumb"><Link to="/">Trang chủ</Link><span aria-hidden="true">›</span><span>Chính sách</span></div>
      <header className="policy-heading"><h1 className="page-title">Chính sách mua hàng</h1><p>Thông tin về đặt hàng, thanh toán, hủy đơn, giao hàng và trả hàng tại Laven.</p></header>
      <div className="policy-grid">
        {SECTIONS.map(([title, rules]) => (
          <section className="card card-body" key={title}>
            <h2>{title}</h2>
            <ul className="stack-sm">{rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
          </section>
        ))}
        <section className="card card-body">
          <h2>Phí vận chuyển</h2>
          <p>Phí tính theo tỉnh / thành phố nhận hàng. Laven chưa giao đến tỉnh / thành không có trong bảng.</p>
          <details><summary>Xem bảng phí vận chuyển</summary>
            {shipping.loading ? <Spinner /> : shipping.error ? <ErrorBox error={shipping.error} /> : (
              <div className="table-wrap"><table className="table">
                <thead><tr><th>Tỉnh / thành phố</th><th>Phí vận chuyển</th></tr></thead>
                <tbody>{shipping.data?.map(({ city, priceShip }) => <tr key={city}><td>{city}</td><td>{money(priceShip)}</td></tr>)}</tbody>
              </table></div>
            )}
          </details>
        </section>
        <section className="card card-body">
          <h2>Hỗ trợ</h2>
          <p className="mb-0">Liên hệ <a className="link" href="tel:19006868">1900 6868</a> hoặc <a className="link" href="mailto:hotro.laven@gmail.com">hotro.laven@gmail.com</a>. Theo dõi đơn tại <Link className="link" to="/account/orders">Đơn hàng của tôi</Link>.</p>
        </section>
      </div>
    </div>
  );
}
