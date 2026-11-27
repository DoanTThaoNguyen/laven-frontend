// [TV2] Chuyển CartResponse của backend thành "dòng giỏ" mà giao diện dùng.
// Backend (CartItemResponse) trả trường phẳng: productName, colorName, size, maxQuantityPerOrder, available...
// Giao diện (CartPage, CheckoutPage của TV3, ProductDetailPage của TV1) đọc dạng:
//   l.key, l.product.displayName, l.color.name, l.variant.size, l.maxQty, l.unavailable
// → gom việc chuyển đổi về MỘT chỗ, các trang khác không phải sửa.

/** 'VAR001|#093F69' – khóa duy nhất của một dòng (biến thể – màu) */
export const lineKey = (variantId, colorId) => `${variantId}|${colorId}`;

/** Mã màu trong DB là chữ hoa (#093F69); backend cũng chuẩn hóa như vậy */
export const normalizeColorId = (colorId) => (colorId || '').trim().toUpperCase();

/** res = CartResponse { items, estimatedTotal } → mảng dòng giỏ */
export function toCartLines(res) {
  const items = Array.isArray(res) ? res : res?.items || [];
  return items.map((it) => ({
    key: lineKey(it.variantId, it.colorId),
    variantId: it.variantId,
    colorId: it.colorId,
    quantity: it.quantity ?? 0,
    originalPrice: it.originalPrice ?? 0, // giá bán (salePrice)
    unitPrice: it.unitPrice ?? 0,         // giá sau khuyến mãi sản phẩm tốt nhất
    subtotal: it.subtotal ?? 0,           // 0 nếu món không mua được
    stock: it.stock ?? 0,
    maxQty: it.maxQuantityPerOrder || 5,
    unavailable: !it.available,           // ngừng bán / hết hàng / không có màu này
    warning: it.warning || null,          // có thể có cảnh báo dù vẫn mua được (số lượng bị cắt)
    product: {
      productId: it.productId,
      productName: it.productName,
      displayName: it.productName || 'Sản phẩm không còn tồn tại',
      categoryName: it.categoryName,
      imageUrl: it.imageUrl,
    },
    color: { colorId: it.colorId, name: it.colorName || it.colorId },
    variant: { variantId: it.variantId, size: it.size },
  }));
}

/**
 * Guest thêm/sửa món: backend preview không báo lỗi mà tự cắt số lượng + cảnh báo.
 * Để Guest được kiểm tra giống Customer (CartService.validateQuantity), so sánh số lượng muốn đặt
 * với số lượng server chấp nhận; vượt thì ném lỗi với cùng thông báo như backend.
 */
export function checkGuestLine(lines, variantId, colorId, wanted) {
  const line = lines.find((l) => l.key === lineKey(variantId, colorId));
  if (!line) throw new Error('Sản phẩm không có màu này');
  if (line.unavailable) throw new Error(line.warning || 'Sản phẩm không còn bán');
  if (wanted > line.stock) throw new Error('Số lượng vượt quá tồn kho');
  if (wanted > line.maxQty) throw new Error('Vượt quá số lượng tối đa cho phép mỗi đơn');
}
