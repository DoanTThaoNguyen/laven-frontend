-- Chạy trong database demo đã có dữ liệu sản phẩm LAVEN.
-- Chọn tối đa 4 sản phẩm còn hàng mỗi danh mục và thêm ưu đãi trực tiếp.
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TEMPORARY TABLE demo_sale_targets AS
SELECT productId, categoryName, position,
       CONCAT('KM20991124', LPAD(categoryPosition * 10 + position, 9, '0')) AS promotionId,
       CASE position WHEN 1 THEN 55 WHEN 2 THEN 35 WHEN 3 THEN 20 ELSE 10 END AS discountValue
FROM (
    SELECT p.productId, c.categoryName,
           ROW_NUMBER() OVER (PARTITION BY c.categoryId ORDER BY p.productId) AS position,
           CASE c.categoryId WHEN 'CAT001' THEN 1 WHEN 'CAT002' THEN 2 WHEN 'CAT003' THEN 3 ELSE 4 END AS categoryPosition
    FROM products p
    JOIN categories c ON c.categoryId = p.categoryId
    WHERE p.status = TRUE AND c.status = TRUE
      AND c.categoryId IN ('CAT001', 'CAT002', 'CAT003', 'CAT004')
      AND EXISTS (
          SELECT 1 FROM variants v
          JOIN color_stocks s ON s.variantId = v.variantId
          WHERE v.productId = p.productId AND s.stock > 0
      )
) ranked
WHERE position <= 4;

START TRANSACTION;

INSERT INTO promotions (promotionId, applyType, code, description, discountType, discountValue,
                        endDate, maxDiscountValue, maxOrderUsage, minOrderValue, name, startDate, status, customerId)
SELECT promotionId, 'PRODUCT', NULL, 'Dữ liệu mẫu kiểm thử bộ lọc ưu đãi LAVEN', 'PERCENT', discountValue,
       CURRENT_DATE + INTERVAL 30 DAY, 0, NULL, 0,
       CONCAT('Demo LAVEN: ', categoryName, ' giảm ', discountValue, '%'), CURRENT_DATE, TRUE, NULL
FROM demo_sale_targets
ON DUPLICATE KEY UPDATE startDate = VALUES(startDate), endDate = VALUES(endDate), status = VALUES(status);

INSERT INTO promotion_products (productId, promotionId)
SELECT productId, promotionId FROM demo_sale_targets
ON DUPLICATE KEY UPDATE promotionId = VALUES(promotionId);

COMMIT;

SELECT t.categoryName AS danhMuc, p.productName AS sanPham, km.discountValue AS phanTramGiam,
       km.startDate, km.endDate
FROM demo_sale_targets t
JOIN promotion_products pp ON pp.promotionId = t.promotionId AND pp.productId = t.productId
JOIN promotions km ON km.promotionId = pp.promotionId AND km.status = TRUE
JOIN products p ON p.productId = pp.productId
ORDER BY t.categoryName, km.discountValue DESC;

DROP TEMPORARY TABLE demo_sale_targets;
