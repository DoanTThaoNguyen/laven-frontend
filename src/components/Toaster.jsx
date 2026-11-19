// Hiển thị các toast trong Redux (state.toast.items)
import { useSelector } from 'react-redux';
import { Icon } from './Icon.jsx';

export default function Toaster() {
  const items = useSelector((s) => s.toast.items);
  return (
    <div className="toasts">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.type}`}>
          <Icon name={t.type === 'error' ? 'alert' : t.type === 'info' ? 'info' : 'check'} size={18} />
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}
