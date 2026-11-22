const groups = [
  { key: 'vali', label: 'Vali', legacyId: 'CAT001', match: /^(va\s*li|luggage|suitcases?)(\b|$)/ },
  { key: 'balo', label: 'Balo', legacyId: 'CAT003', match: /^(ba\s*lo|backpacks?)(\b|$)/ },
  { key: 'tui-xach', label: 'Túi xách', legacyId: 'CAT002', match: /^(tui xach|handbags?)(\b|$)/ },
];

export function catalogGroupForName(name = '') {
  const normalized = name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim();
  return groups.find(({ match }) => match.test(normalized));
}

export function resolveCatalogCategory(value, categories = []) {
  const exact = categories.find(({ categoryId }) => categoryId === value);
  if (exact) return { name: exact.categoryName, group: catalogGroupForName(exact.categoryName)?.key, ids: [exact.categoryId] };

  const group = groups.find(({ key, legacyId }) => key === value || legacyId === value);
  if (!group) return { ids: value ? [value] : [] };
  return {
    name: group.label, group: group.key,
    ids: categories.filter(({ categoryName }) => catalogGroupForName(categoryName) === group).map(({ categoryId }) => categoryId),
  };
}
