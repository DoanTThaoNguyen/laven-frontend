import { Link } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';

const steps = ['Giỏ hàng', 'Đặt hàng', 'Thanh toán'];

export default function PurchaseHeader({ step, title, children }) {
  return (
    <header className="purchase-header">
      <nav aria-label="Tiến trình mua hàng">
        <ol className="purchase-progress">
          {steps.map((label, index) => (
            <li key={label} aria-current={index === step ? 'step' : undefined} data-complete={index < step}>
              <span className="purchase-marker" aria-hidden="true">{index < step ? <Icon name="check" size={15} /> : index + 1}</span>
              {index === 0 && step === 1 ? <Link to="/cart">{label}</Link> : <span>{label}</span>}
            </li>
          ))}
        </ol>
      </nav>
      <div><h1 className="page-title">{title}</h1>{children}</div>
    </header>
  );
}
