// [TV1] UC02 – Chi tiết sản phẩm: hình ảnh, thông số, biến thể (kích thước), màu và tồn kho từng biến thể–màu.
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, navigate } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import ProductCard from '../../components/ProductCard.jsx';
import SimilarProducts from '../../components/SimilarProducts.jsx';
import { Spinner, ErrorBox, QtyInput, ProductImage } from '../../components/ui.jsx';
import { getProduct, getProducts } from '../../services/productService.js';
import { useCart, useToast, useAuth } from '../../store/hooks.js';
import { money, fmtDate, discountText } from '../../utils/format.js';

export default function ProductDetailPage({ params, query }) {
  const { data: p, isPending: loading, error } = useQuery({
    queryKey: ['public', 'product', params.id],
    queryFn: () => getProduct(params.id),
    staleTime: 2 * 60 * 1000,
  });
  const related = useQuery({
    queryKey: ['public', 'products', 'related', p?.categoryId],
    queryFn: () => getProducts({ category: p.categoryId, pageSize: 5 }),
    enabled: Boolean(p?.categoryId),
    staleTime: 2 * 60 * 1000,
  });
  const cart = useCart();
  const toast = useToast();
  const { isStaff } = useAuth();
  const [variantId, setVariantId] = useState(null);
  const [colorId, setColorId] = useState(null);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);
  const variantControls = useRef(null);

  useEffect(() => {
    if (!p) return;
    const requestedVariant = query?.variantId && p.variants.find((x) => x.variantId === query.variantId);
    const v = requestedVariant
      || p.variants.find((x) => x.colors.some((c) => c.stock > 0))
      || p.variants.find((x) => x.colors.length > 0);
    const requestedColor = query?.colorId && v?.colors.find((c) => c.colorId.toUpperCase() === query.colorId.toUpperCase());
    setVariantId(v?.variantId);
    setColorId((requestedColor || v?.colors.find((c) => c.stock > 0) || v?.colors[0])?.colorId);
    setQty(1);
  }, [p, query?.variantId, query?.colorId]);

  useEffect(() => {
    if (query?.buy === '1' && p) {
      variantControls.current?.focus();
    }
  }, [p, query?.buy]);

  useEffect(() => { setPreviewImage(null); }, [p, variantId, colorId]);

  if (loading) return <Spinner />;
  if (error) return <div className="container page"><ErrorBox error={error} /></div>;

  const comingSoon = p.variants.every((v) => v.colors.length === 0);
  const variant = p.variants.find((v) => v.variantId === variantId);
  const color = variant?.colors.find((c) => c.colorId === colorId);
  const stock = color?.stock ?? 0;
  const inCart = cart.lines.find((l) => l.variantId === variantId && l.colorId === colorId)?.quantity || 0;
  const maxQty = Math.max(0, Math.min(stock, p.maxQuantityPerOrder || 5) - inCart);
  const salePrice = variant?.salePrice ?? p.salePrice ?? p.minSalePrice;
  const finalPrice = variant?.finalPrice ?? (variant?.salePrice != null ? salePrice : p.finalPrice);
  const discount = comingSoon ? 0 : Math.max(0, (salePrice ?? 0) - (finalPrice ?? 0));
  const pct = discount && salePrice ? Math.round((discount / salePrice) * 100) : 0;
  const productImages = p.images ?? p.imageUrls ?? [];
  const selectedImage = color?.imageUrl
    || (variantId && colorId && productImages.find((image) => image?.variantId === variantId && image?.colorId === colorId))
    || (colorId && productImages.find((image) => !image?.variantId && image?.colorId === colorId))
    || productImages.find((image) => !image?.variantId && !image?.colorId);
  const galleryImages = [...new Set(productImages
    .filter((image) => !image?.variantId && !image?.colorId)
    .map((image) => typeof image === 'string' ? image : image?.imageUrl || image?.url).filter(Boolean))];
  const mainImage = previewImage || selectedImage;
  const mainImageUrl = typeof mainImage === 'string' ? mainImage : mainImage?.imageUrl || mainImage?.url;
  const gallery = { ...p, images: mainImage ? [mainImage] : [],
    imageUrl: productImages.length ? undefined : p.imageUrl };

  async function addToCart(goCart) {
    setBusy(true);
    try {
      await cart.add({ variantId, colorId, quantity: qty });
      toast.success('Đã thêm vào giỏ hàng');
      if (goCart) navigate('/cart');
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  }

  const specs = [
    ['Thương hiệu', p.brand], ['Xuất xứ', p.origin], ['Chất liệu', p.material],
    ['Chống nước', p.waterResistance], ['Bánh xe', p.wheel], ['Khóa kéo', p.zipper], ['Bảo hành', p.warranty],
  ].filter(([, v]) => v);
  const highlights = [
    ['Kích thước', variant?.size],
    ['Khối lượng', variant?.weight ? `${variant.weight} kg` : null],
    ['Dung tích', variant?.capacity ? `${variant.capacity} L` : null],
    ['Chất liệu', p.material],
  ].filter(([, value]) => value);

  return (
    <div className="container page retail-detail">
      <div className="breadcrumb">
        <Link to="/">Trang chủ</Link> <Icon name="chevronRight" size={14} />
        <Link to={`/products?category=${p.categoryId}`}>{p.categoryName}</Link> <Icon name="chevronRight" size={14} />
        <span>{p.brand} {p.productName}</span>
      </div>

      <div className="pd-layout">
        <div className="retail-gallery">
          <div className="pd-gallery-main"><ProductImage product={gallery} color={colorId} priority /></div>
          {galleryImages.length > 0 && <div className="retail-gallery-thumbnails" role="group" aria-label="Ảnh sản phẩm">
            {galleryImages.map((url, index) => <button type="button" key={url} className="retail-gallery-thumbnail"
              aria-label={`Xem ảnh sản phẩm ${index + 1}`} aria-pressed={url === mainImageUrl}
              onClick={() => setPreviewImage(url)}>
              <ProductImage product={{ ...p, images: [url] }} />
            </button>)}
          </div>}
        </div>

        <section className="retail-buy-panel" aria-label="Thông tin mua hàng">
          <div className="pcard-brand">{p.brand}</div>
          <h1 className="pd-title">{p.displayName}</h1>
          <div className="row small muted wrap">
            <span>{comingSoon ? 'Đang cập nhật' : p.totalStock > 0 ? `Còn ${p.totalStock} sản phẩm` : 'Tạm hết hàng'}</span>
          </div>

          <div className="pd-price">
            <span className={`now ${comingSoon ? 'detail-coming-soon' : discount ? '' : 'normal'}`}>{comingSoon ? 'Sắp ra mắt' : finalPrice == null ? 'Chưa có giá' : money(finalPrice)}</span>
            {discount > 0 && <><del className="price-old">{money(salePrice)}</del><span className="discount-tag">−{pct}%</span></>}
          </div>
          {discount > 0 && <p className="detail-saving">Tiết kiệm {money(discount)}</p>}
          {!comingSoon && p.bestPromotion && (
            <div className="alert alert-warning mb-16"><Icon name="tag" size={18} />
              <div><b>{p.bestPromotion.name}</b> – {discountText(p.bestPromotion)}. Áp dụng đến {fmtDate(p.bestPromotion.endDate)}.</div>
            </div>
          )}

          {!comingSoon && <>
            <div className="pd-option">
              <span className="label">Màu sắc: <span className="muted" style={{ fontWeight: 400 }}>{color?.name}</span></span>
              <div className="row wrap detail-color-choices">
                {variant?.colors.map((c) => {
                  const matchingImage = productImages.find((image) => image?.variantId === variantId && image?.colorId === c.colorId);
                  const imageUrl = c.imageUrl || matchingImage?.imageUrl || matchingImage?.url;
                  return (
                    <button type="button" aria-label={c.stock > 0 ? c.name : `${c.name} · Hết hàng`}
                      aria-pressed={c.colorId === colorId} key={c.colorId} title={`${c.name} – còn ${c.stock}`}
                      className="detail-color-choice" onClick={() => { setColorId(c.colorId); setQty(1); }}>
                      <span className="detail-color-image" aria-hidden="true">
                        {imageUrl ? <ProductImage product={{ imageUrl, categoryName: p.categoryName }} color={c.colorId} transparentArt />
                          : <span className="swatch sm" style={{ backgroundColor: c.colorId }} />}
                      </span>
                      <span>{c.name}</span>
                    </button>
                  );
                })}
              </div>
              <div className="small mt-8">
                {stock > 0
                  ? <span style={{ color: stock <= 5 ? 'var(--warning)' : 'var(--success)' }}>● {stock <= 5 ? `Chỉ còn ${stock} sản phẩm` : `Còn hàng (${stock})`}</span>
                  : <span style={{ color: 'var(--danger)' }}>● Hết hàng</span>}
              </div>
            </div>

            <div className="pd-option">
              <span ref={variantControls} tabIndex={-1} className="label">Kích thước: <span className="muted" style={{ fontWeight: 400 }}>{variant?.size}</span></span>
              <div className="chips detail-size-choices">
                {p.variants.map((v) => {
                  const has = v.colors.some((c) => c.stock > 0);
                  return <button type="button" aria-pressed={v.variantId === variantId} key={v.variantId} className="chip detail-size-choice" disabled={!has}
                    onClick={() => {
                      const nextColor = v.colors.find((c) => c.colorId === colorId)
                        || v.colors.find((c) => c.stock > 0) || v.colors[0];
                      setVariantId(v.variantId); setColorId(nextColor?.colorId); setQty(1);
                    }}>{v.size}</button>;
                })}
              </div>
            </div>
          </>}

          {!isStaff && (
            <>
              <div className="pd-option">
                <span className="label">Số lượng</span>
                <div className="row">
                  <QtyInput value={qty} max={Math.max(1, maxQty)} onChange={setQty} disabled={maxQty === 0} />
                  <span className="small muted">Tối đa {p.maxQuantityPerOrder || 5} sản phẩm mỗi màu/kích thước trong một đơn{inCart > 0 && ` · đã có ${inCart} trong giỏ`}</span>
                </div>
              </div>
              <div className="pd-buy">
                <button className="btn btn-outline btn-lg flex-1" disabled={busy || maxQty === 0} onClick={() => addToCart(false)}><Icon name="bag" size={18} /> Thêm vào giỏ</button>
                <button className="btn btn-primary btn-lg flex-1" disabled={busy || maxQty === 0} onClick={() => addToCart(true)}>Mua ngay</button>
              </div>
            </>
          )}

          <div className="detail-assurance grid-3 mt-24 small">
            {[['shield', 'Chính hãng 100%'], ['truck', 'Giao toàn quốc'], ['refresh', 'Trả hàng 7 ngày']].map(([i, t]) => (
              <div key={t} className="row" style={{ gap: 8 }}><span className="usp-icon" style={{ width: 34, height: 34 }}><Icon name={i} size={16} /></span>{t}</div>
            ))}
          </div>
          <Link to="/policy" className="store-link">Xem chính sách mua hàng <Icon name="chevronRight" size={16} /></Link>
        </section>
      </div>

      {highlights.length > 0 && <dl className="detail-highlights">
        {highlights.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>}

      <div className="grid-2 pd-specs mt-24" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-header"><h3>Mô tả sản phẩm</h3></div>
          <div className="card-body">
            <p>{p.description || 'Đang cập nhật mô tả.'}</p>
            <h4 className="mt-16">Thông số theo kích thước</h4>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Kích thước</th><th>Khối lượng</th><th>Dung tích</th><th>D × R × C (cm)</th></tr></thead>
                <tbody>
                  {p.variants.map((v) => (
                    <tr key={v.variantId}><td className="bold">{v.size}</td><td>{v.weight ? `${v.weight} kg` : '—'}</td><td>{v.capacity ? `${v.capacity} L` : '—'}</td><td>{[v.length, v.width, v.height].every(Boolean) ? `${v.length} × ${v.width} × ${v.height}` : '—'}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card-header"><h3>Thông tin chi tiết</h3></div>
          <table className="table spec-table"><tbody>{specs.map(([k, v]) => <tr key={k}><td>{k}</td><td className="bold">{v}</td></tr>)}</tbody></table>
        </div>
      </div>

      <SimilarProducts productId={p.productId} />
      {related.data?.length > 1 && (
        <section className="section">
          <div className="section-head"><h2 className="section-title mb-0" style={{ fontSize: 24 }}>Sản phẩm cùng loại</h2></div>
          <div className="product-grid">{related.data.filter((x) => x.productId !== p.productId).slice(0, 4).map((x) => <ProductCard key={x.productId} p={x} />)}</div>
        </section>
      )}
    </div>
  );
}
