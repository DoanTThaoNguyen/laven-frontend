import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { ErrorBox } from '../../components/ui.jsx';

function FilterGroup({ group, draft, setDraft, namePrefix }) {
  const selected = group.getValue(draft);
  const selectedLabel = group.choices.find(([value]) => value === selected)?.[1];
  return (
    <details className="filter-drawer-group">
      <summary>
        <span>{group.label}{selectedLabel && selected !== group.empty && <small>{selectedLabel}</small>}</span>
        <Icon name="chevronDown" size={18} />
      </summary>
      <div className="filter-drawer-choices" role="group" aria-label={group.label}>
        {group.choices.map(([value, label]) => (
          <label className="filter-choice" key={value}>
            <input type="radio" name={namePrefix + group.id} checked={selected === value}
              onChange={() => setDraft((previous) => ({ ...previous, ...group.toPatch(value) }))} />
            <span>{group.id === 'color' && /^#[0-9a-f]{3,8}$/i.test(value) && <i aria-hidden="true" style={{ backgroundColor: value }} />}{label}</span>
          </label>
        ))}
      </div>
    </details>
  );
}

export default function CatalogFilterDrawer({ groups, filters, emptyFilters, count, countProducts, optionsError, onApply, onDismiss }) {
  const ref = useRef(null);
  const namePrefix = useId();
  const [draft, setDraft] = useState(filters);
  const [preview, setPreview] = useState(null);
  const draftKey = JSON.stringify(draft);
  const changed = draftKey !== JSON.stringify(filters);

  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (!changed) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const total = await countProducts(JSON.parse(draftKey));
        if (active) setPreview({ key: draftKey, total });
      } catch {
        if (active) setPreview({ key: draftKey, total: null });
      }
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [draftKey, changed, countProducts]);

  const total = changed ? (preview?.key === draftKey ? preview.total : null) : count;
  const hasFilters = Object.values(draft).some(Boolean);

  return (
    <dialog ref={ref} id="catalog-filters" className="filter-drawer" aria-labelledby="filter-drawer-title"
      onCancel={(event) => { event.preventDefault(); onDismiss(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onDismiss(); }}>
      <form className="filter-drawer-layout" onSubmit={(event) => { event.preventDefault(); onApply(draft); }}>
        <header className="filter-drawer-head">
          <h2 id="filter-drawer-title">Bộ lọc</h2>
          <button type="button" className="btn btn-ghost" disabled={!hasFilters} onClick={() => setDraft(emptyFilters)}>Xóa tất cả</button>
          <button type="button" className="btn btn-ghost btn-icon filter-drawer-close" autoFocus aria-label="Đóng bộ lọc" onClick={onDismiss}>
            <Icon name="x" size={21} />
          </button>
        </header>
        <div className="filter-drawer-body">
          <ErrorBox error={optionsError} />
          {groups.map((group) => <FilterGroup key={group.id} group={group} draft={draft} setDraft={setDraft}
            namePrefix={namePrefix} />)}
          <label className="checkbox filter-drawer-sale">
            <input type="checkbox" checked={!!draft.onSale}
              onChange={(event) => setDraft((previous) => ({ ...previous, onSale: event.target.checked ? '1' : '' }))} />
            Chỉ xem sản phẩm đang giảm giá
          </label>
        </div>
        <footer className="filter-drawer-footer">
          <button type="button" className="btn btn-outline" disabled={!hasFilters} onClick={() => setDraft(emptyFilters)}>Xóa lọc</button>
          <button type="submit" className="btn btn-primary" aria-live="polite">{total == null ? 'Áp dụng bộ lọc' : `Xem ${total} sản phẩm`}</button>
        </footer>
      </form>
    </dialog>
  );
}
