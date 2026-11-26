export default function ProductSaleStatus({ name, status, onChange, disabled }) {
  return <fieldset className="product-status-options draft-fieldset" disabled={disabled}>
    <legend className="label">Trạng thái</legend>
    <div className="row wrap">
      <label><input type="radio" name={name} checked={status} onChange={() => onChange(true)} /> Đang bán</label>
      <label><input type="radio" name={name} checked={!status} onChange={() => onChange(false)} /> Ngừng bán</label>
    </div>
  </fieldset>;
}
