import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function mockCatalog() {
  const category = { categoryId: 'CAT001', categoryName: 'Loại A', status: true };
  const products = Array.from({ length: 13 }, (_, index) => ({
    productId: `PRO${String(index).padStart(3, '0')}`, productName: `a${index + 1}`,
    categoryId: category.categoryId, brand: 'Test', status: index !== 2,
    stopSellingReason: index === 2 ? 'Hàng lỗi' : null, colors: [{}], variants: [],
  }));
  const source = readFileSync(new URL('../src/mock/handlers/staff.js', import.meta.url), 'utf8');
  const functions = source.slice(source.indexOf('export async function listProductsAdmin('),
    source.indexOf('export async function getProductAdmin(')).replaceAll('export ', '');
  const api = new Function('staff', 'db', 'productView', 'fail', `${functions}\nreturn { listProductsAdmin, listProductAdminPage };`)(
    () => {}, { products }, (product) => ({ ...product, category, categoryStatus: category.status,
      displayName: product.productName }), (status, message) => { throw new Error(message); });
  return { ...api, category, products };
}

test('category off/on preserves individually stopped products and paginates effective status', async () => {
  const api = mockCatalog();
  assert.equal((await api.listProductAdminPage({ status: true })).total, 12);
  assert.equal((await api.listProductAdminPage({ status: false })).total, 1);
  api.category.status = false;
  assert.equal((await api.listProductAdminPage({ status: true })).total, 0);
  const first = await api.listProductAdminPage({ status: false });
  const second = await api.listProductAdminPage({ status: false, page: 1 });
  assert.equal(first.total, 13);
  assert.equal(first.products.length, 10);
  assert.equal(first.nextPage, 1);
  assert.equal(second.products.length, 3);
  assert.equal(second.nextPage, null);
  assert.equal((await api.listProductsAdmin({ status: 'off' })).length, 13);
  assert.equal(api.products.filter((product) => product.status).length, 12);
  api.category.status = true;
  assert.equal((await api.listProductAdminPage({ status: true })).total, 12);
  const stopped = await api.listProductAdminPage({ status: false });
  assert.equal(stopped.total, 1);
  assert.equal(stopped.products[0].productName, 'a3');
  assert.equal(stopped.products[0].stopSellingReason, 'Hàng lỗi');
});

test('coming-soon products are stopped when their category stops', async () => {
  const api = mockCatalog();
  api.products[0].colors = [];
  assert.equal((await api.listProductAdminPage({ comingSoon: true })).total, 1);
  api.category.status = false;
  assert.equal((await api.listProductAdminPage({ comingSoon: true })).total, 0);
  const result = await api.listProductAdminPage({ status: false });
  assert.ok(result.products.every((product) => !product.comingSoon));
});

test('selling page rejects a backend response that ignores category status', async () => {
  const source = readFileSync(new URL('../src/services/productAdminService.js', import.meta.url), 'utf8')
    .replace(/^import .*;\r?\n/gm, '').replaceAll('export ', '');
  const list = new Function('http', 'USE_MOCK', `${source}\nreturn listProductsAdminPage;`)(
    { get: async () => ({ products: [{ status: true, categoryStatus: false, comingSoon: false }] }) }, false);
  await assert.rejects(list({ status: 'on' }), /Máy chủ trả sai trạng thái/);
});

test('legacy mock drafts keep product data and become selectable stopped products', async () => {
  const store = readFileSync(new URL('../src/mock/store.js', import.meta.url), 'utf8');
  const normalizeSource = store.slice(store.indexOf('function normalizeLegacyDrafts('), store.indexOf('function load()'));
  const normalize = new Function(`${normalizeSource}\nreturn normalizeLegacyDrafts;`)();
  const product = { productId: 'PRO001', productName: 'Old draft', brand: 'Test', categoryId: 'CAT001',
    status: false, stopSellingReason: 'Chờ kiểm tra', expectedImageCount: 2, draftRequestId: 'old-request' };
  const db = { products: [product], productImages: [{ productId: 'PRO001', imageUrl: 'photo.jpg' }],
    variants: [{ productId: 'PRO001', variantId: 'VAR001' }], colorStocks: [{ variantId: 'VAR001', stock: 3 }] };
  const expected = structuredClone(db);
  delete expected.products[0].expectedImageCount;
  delete expected.products[0].draftRequestId;
  assert.deepEqual(normalize(db), expected);
  assert.deepEqual(normalize(db), expected);

  const source = readFileSync(new URL('../src/mock/handlers/staff.js', import.meta.url), 'utf8');
  const functions = source.slice(source.indexOf('export async function listCategoryProductPage('),
    source.indexOf('export async function saveCategory(')).replaceAll('export ', '');
  const api = new Function('staff', 'db', 'byId', 'save', 'fail', `${functions}\nreturn { listCategoryProductPage, updateCategoryProductStatuses };`)(
    () => {}, db, { category: () => ({ status: true }) }, () => {},
    (status, message) => { throw new Error(message); });
  const result = await api.listCategoryProductPage('CAT001', { status: 'stopped' });
  assert.equal(result.products.length, 1);
  assert.equal(result.counts.stopped, 1);
  assert.equal(result.counts.draft, 0);
  assert.deepEqual(await api.updateCategoryProductStatuses('CAT001', {
    allMatching: true, filterStatus: 'stopped', status: true, expectedCount: 1,
  }), { updated: 1 });
  assert.equal(product.status, true);
  assert.equal(product.stopSellingReason, null);
  assert.deepEqual(db.productImages, expected.productImages);
  assert.deepEqual(db.variants, expected.variants);
  assert.deepEqual(db.colorStocks, expected.colorStocks);
});
