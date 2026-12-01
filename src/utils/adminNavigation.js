export function adminReturnTo(value, fallback) {
  if (typeof value !== 'string' || /[\r\n#]/.test(value)) return fallback;
  const path = value.split('?')[0];
  return /^\/admin\/(?:products(?:\/[A-Za-z0-9_-]+)?|customers(?:\/[A-Za-z0-9_-]+)?|categories|chat)$/.test(path)
    ? value : fallback;
}

export function adminReturnLabel(to) {
  if (to.startsWith('/admin/chat')) return 'Chat với khách';
  if (to.startsWith('/admin/categories')) return 'Loại sản phẩm';
  if (to.startsWith('/admin/customers')) return 'Khách hàng';
  return 'Sản phẩm';
}
