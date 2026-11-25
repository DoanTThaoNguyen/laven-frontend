-- Updates the LAVEN demo database. Existing image URLs are preserved.
USE laven_demo_full;
ALTER TABLE categories ADD COLUMN IF NOT EXISTS imageUrl VARCHAR(2048) NULL;
ALTER TABLE color_stocks ADD COLUMN IF NOT EXISTS imageUrl VARCHAR(2048) NULL;

START TRANSACTION;
UPDATE categories c
SET c.imageUrl = (
    SELECT i.imageUrl
    FROM products p JOIN product_images i ON i.productId = p.productId
    WHERE p.categoryId = c.categoryId AND p.status = TRUE
    ORDER BY p.productId, i.productImageId
    LIMIT 1
)
WHERE c.imageUrl IS NULL OR c.imageUrl = '';

-- Older backend schemas may have only product-level photos.
SET @laven_has_variant_images = (
    SELECT COUNT(*) = 2 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'product_images'
      AND COLUMN_NAME IN ('variantId', 'colorId')
);
SET @laven_backfill_stock_images = IF(@laven_has_variant_images,
    'UPDATE color_stocks s
     JOIN (
         SELECT variantId, colorId, MIN(productImageId) AS firstImageId
         FROM product_images
         WHERE variantId IS NOT NULL AND colorId IS NOT NULL
         GROUP BY variantId, colorId
     ) matches ON matches.variantId = s.variantId AND matches.colorId = s.colorId
     JOIN variants v ON v.variantId = s.variantId
     JOIN product_images i ON i.productImageId = matches.firstImageId AND i.productId = v.productId
     SET s.imageUrl = i.imageUrl
     WHERE s.imageUrl IS NULL OR s.imageUrl = ''''',
    'SELECT ''No legacy size/color image assignments to copy'' AS info'
);
PREPARE laven_update_images FROM @laven_backfill_stock_images;
EXECUTE laven_update_images;
DEALLOCATE PREPARE laven_update_images;
COMMIT;

SELECT 'categories' AS tableName, COUNT(*) AS withImage FROM categories WHERE NULLIF(imageUrl, '') IS NOT NULL
UNION ALL
SELECT 'color_stocks', COUNT(*) FROM color_stocks WHERE NULLIF(imageUrl, '') IS NOT NULL;
