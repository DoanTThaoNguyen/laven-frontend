import { useRef, useState } from 'react';
import { ProductImage, ErrorBox, useAsync } from '../../components/ui.jsx';
import { Link } from '../../router.jsx';
import { getFeaturedProducts } from '../../services/productService.js';
import { money } from '../../utils/format.js';

const categories = [['', 'Tất cả'], ['vali', 'Vali'], ['balo', 'Balo'], ['tui-xach', 'Túi xách']];

export default function FeaturedShowroom() {
  const [category, setCategory] = useState('');
  const [order, setOrder] = useState(null);
  const stage = useRef(null);
  const queue = useRef(null);
  const result = useAsync(() => getFeaturedProducts(category), [category]);
  const products = result.loading || result.error ? [] : (order ?? result.data ?? []);
  const [active, ...waiting] = products;

  function select(product, event) {
    const stageBox = stage.current.getBoundingClientRect();
    const source = event.currentTarget.querySelector('.featured-thumbnail');
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const box = source.getBoundingClientRect();
      const outgoing = stage.current.cloneNode(true);
      outgoing.classList.add('featured-outgoing');
      outgoing.setAttribute('aria-hidden', 'true');
      stage.current.parentElement.append(outgoing);
      outgoing.animate([{ transform: 'translateX(0)', opacity: 1 }, { transform: 'translateX(-120%)', opacity: 0 }], { duration: 600, easing: 'ease-in-out' }).finished.then(() => outgoing.remove(), () => outgoing.remove());
      requestAnimationFrame(() => {
        stage.current?.getAnimations().forEach((animation) => animation.cancel());
        stage.current?.animate([
          { transform: `translate(${box.left - stageBox.left}px, ${box.top - stageBox.top}px) scale(${box.width / stageBox.width})` },
          { transform: 'none' },
        ], { duration: 700, easing: 'ease-in-out' });
        queue.current?.animate([{ opacity: .75, transform: 'translate(8px, 7px)' }, { opacity: 1, transform: 'none' }], { duration: 300 });
      });
    }
    setOrder([product, ...waiting.filter((item) => item.productId !== product.productId), active]);
  }

  return (
    <section className="featured-showroom store-section" aria-labelledby="featured-title">
      <header className="featured-header">
        <h2 id="featured-title">Sản phẩm nổi bật</h2>
        <div className="featured-filters" aria-label="Danh mục nổi bật">
          {categories.map(([key, label]) => (
            <button type="button" key={key} className="btn btn-outline" aria-pressed={key === category} onClick={() => {
              if (key !== category) { setOrder(null); setCategory(key); }
            }}>{label}</button>
          ))}
        </div>
      </header>
      {result.error ? <ErrorBox error={result.error} /> : result.loading ? <p role="status">Đang tải sản phẩm…</p>
        : !active ? <p>Danh mục này chưa có sản phẩm còn hàng.</p> : (
          <div className="featured-display">
            <div className="featured-info" key={active.productId}>
              <p className="muted small">{active.brand || active.categoryName}</p>
              <h3>{active.displayName}</h3>
              {active.description && <p className="featured-description">{active.description}</p>}
              <dl>
                <div><dt>Kích thước</dt><dd>{active.featuredSize || '—'}</dd></div>
                <div><dt>Chất liệu</dt><dd>{active.material || '—'}</dd></div>
                <div><dt>Giá bán</dt><dd>{money(active.finalPrice)}</dd></div>
              </dl>
              <div className="featured-actions">
                <Link className="btn btn-primary" to={`/products/${encodeURIComponent(active.productId)}?buy=1`}>Chọn mua</Link>
                <Link className="btn btn-outline" to={`/products/${encodeURIComponent(active.productId)}`}>Xem chi tiết</Link>
              </div>
            </div>
            <div className="featured-stage" ref={stage}><ProductImage product={active} priority transparentArt /></div>
            <div className="featured-queue" ref={queue} aria-label="Sản phẩm chờ">
              {waiting.map((product) => (
                <button type="button" key={product.productId} onClick={(event) => select(product, event)}>
                  <span className="featured-thumbnail"><ProductImage product={product} transparentArt /></span>
                  <span>{product.displayName}</span>
                </button>
              ))}
            </div>
          </div>
        )}
    </section>
  );
}
