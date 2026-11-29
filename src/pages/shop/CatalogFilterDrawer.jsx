import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { ErrorBox } from '../../components/ui.jsx';

function FilterGroup({ group, draft, setDraft, namePrefix }) {
  const selected = group.getValue(draft);
  const selectedLabel = group.multiple ? selected.length || null
    : selected !== group.empty && group.choices.find(([value]) => value === selected)?.[1];
  return (
    <details className="filter-drawer-group">
      <summary>
        <span>{group.label}{selectedLabel && <small>{group.multiple ? `(${selectedLabel})` : selectedLabel}</small>}</span>
        <Icon name="chevronDown" size={18} />
      </summary>
      <div className="filter-drawer-choices" role="group" aria-label={group.label}>
        {group.choices.map(([value, label]) => (
          <label className="filter-choice" key={value}>
            <input type={group.multiple ? 'checkbox' : 'radio'} name={namePrefix + group.id}
              checked={group.multiple ? selected.includes(value) : selected === value}
              onChange={() => setDraft((previous) => {
                if (!group.multiple) return { ...previous, ...group.toPatch(value) };
                const values = group.getValue(previous);
                const next = values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
                return { ...previous, ...group.toPatch(next) };
              })} />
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

  useLayoutEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  function dismiss() {
    ref.current?.close();
    onDismiss();
  }

  function apply() {
    ref.current?.close();
    onApply(draft);
  }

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
  const selectedOptions = groups.flatMap((group) => {
    const selection = group.getValue(draft);
    const values = group.multiple ? selection : selection === group.empty ? [] : [selection];
    return values.map((value) => ({ key: `${group.id}:${value}`,
      label: group.choices.find(([choice]) => choice === value)?.[1] ?? (group.multiple ? value : 'Khoảng giá tùy chọn'),
      clear: group.toPatch(group.multiple ? values.filter((item) => item !== value) : group.empty) }));
  });

  return (
    <dialog ref={ref} id="catalog-filters" className="filter-drawer" aria-labelledby="filter-drawer-title"
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}>
      <div className="filter-drawer-layout">
        <div>
        <header className="filter-drawer-head">
          <h2 id="filter-drawer-title">Bộ lọc</h2>
          <button type="button" className="btn btn-ghost" disabled={!hasFilters} onClick={() => setDraft(emptyFilters)}>Xóa tất cả</button>
          <button type="button" className="btn btn-ghost btn-icon filter-drawer-close" autoFocus aria-label="Đóng bộ lọc" onClick={dismiss}>
            <Icon name="x" size={21} />
          </button>
        </header>
        {selectedOptions.length > 0 && <div className="filter-drawer-selected">
          {selectedOptions.map(({ key, label, clear }) => <button key={key} type="button" className="catalog-applied-chip"
            aria-label={`Bỏ bộ lọc ${label}`} onClick={() => setDraft((previous) => ({ ...previous, ...clear }))}>
            {label}<Icon name="x" size={12} />
          </button>)}
        </div>}
        </div>
        <div className="filter-drawer-body">
          <ErrorBox error={optionsError} />
          {groups.map((group) => <FilterGroup key={group.id} group={group} draft={draft} setDraft={setDraft}
            namePrefix={namePrefix} />)}
          <label className="checkbox filter-drawer-sale">
            <input type="checkbox" checked={!!draft.onSale}
              onChange={(event) => setDraft((previous) => ({ ...previous, onSale: event.target.checked ? '1' : '' }))} />
            Chỉ xem sản phẩm đang giảm giá
          </label>
          <label className="checkbox filter-drawer-sale">
            <input type="checkbox" checked={!!draft.comingSoon}
              onChange={(event) => setDraft((previous) => ({ ...previous, comingSoon: event.target.checked ? '1' : '' }))} />
            Chỉ xem sản phẩm sắp ra mắt
          </label>
        </div>
        <footer className="filter-drawer-footer">
          <button type="button" className="btn btn-outline" disabled={!hasFilters} onClick={() => setDraft(emptyFilters)}>Xóa lọc</button>
          <button type="button" className="btn btn-primary" onClick={apply} aria-live="polite">{total == null ? 'Áp dụng bộ lọc' : `Xem ${total} sản phẩm`}</button>
        </footer>
      </div>
    </dialog>
  );
}
