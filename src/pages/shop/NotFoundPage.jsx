import { Link } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';

export default function NotFoundPage({ forbidden }) {
  return (
    <div className="container page">
      <section className="route-message">
        <Icon name={forbidden ? 'lock' : 'search'} size={32} />
        <h1 className="page-title">{forbidden ? 'Bạn chưa có quyền truy cập' : 'Không tìm thấy trang'}</h1>
        <p className="muted">{forbidden ? 'Tài khoản hiện tại không thể mở trang này.' : 'Đường dẫn có thể đã thay đổi. Bạn có thể tiếp tục mua sắm từ danh mục.'}</p>
        <div className="row wrap" style={{ justifyContent: 'center' }}>
          <Link className="btn btn-outline" to="/">Về trang chủ</Link>
          <Link className="btn btn-primary" to="/products">Xem sản phẩm</Link>
        </div>
      </section>
    </div>
  );
}
