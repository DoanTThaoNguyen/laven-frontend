import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filterValues } from '../src/utils/catalogFilterValues.js';
import { resolveCatalogCategory } from '../src/utils/catalogCategories.js';

function services(http) {
  const source = readFileSync(new URL('../src/services/productService.js', import.meta.url), 'utf8')
    .replace(/^import .*;\r?\n/gm, '').replace(/export /g, '');
  return new Function('http', 'USE_MOCK', 'filterValues', 'resolveCatalogCategory',
    source + '\nreturn { getProductsPage, getFilterOptions };')(http, false, filterValues, resolveCatalogCategory);
}

test('multiple sizes and colors use one paged request with all filters together', async () => {
  const calls = [];
  const api = services({ get: async (path, config) => {
    calls.push({ path, config });
    return { products: [{ productId: 'P1', minSalePrice: 172000, finalPrice: 142000 }], total: 26, nextPage: 1 };
  } });
  const page = await api.getProductsPage({ size: '["S","L"]', color: '["#FF0000","#000000"]', minPrice: '', maxPrice: '300000' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, '/api/public/products/page');
  assert.deepEqual(calls[0].config.params.sizes, ['S', 'L']);
  assert.deepEqual(calls[0].config.params.colorIds, ['#FF0000', '#000000']);
  assert.equal(calls[0].config.params.minPrice, undefined);
  assert.equal(calls[0].config.params.pageSize, 20);
  assert.equal(calls[0].config.paramsSerializer.indexes, null);
  assert.equal(page.products[0].salePrice, 172000);
  assert.equal(page.products[0].finalPrice, 142000);
  assert.equal(page.total, 26);
});

test('coming soon is sent to the paged endpoint and cleared when unchecked', async () => {
  const calls = [];
  const api = services({ get: async (path, config) => {
    calls.push(config.params);
    return { products: [], total: 0, nextPage: null };
  } });
  await api.getProductsPage({ comingSoon: '1' });
  await api.getProductsPage({ comingSoon: '' });
  assert.equal(calls[0].comingSoon, true);
  assert.equal(calls[1].comingSoon, undefined);
});

test('an empty category group returns no matches without fetching the whole catalog', async () => {
  const calls = [];
  const api = services({ get: async (path) => { calls.push(path); return []; } });
  assert.deepEqual(await api.getProductsPage({ category: 'vali' }), { products: [], total: 0, nextPage: null });
  assert.deepEqual(calls, ['/api/public/categories']);
});

test('concurrent identical pages share a request and errors can be retried', async () => {
  let calls = 0;
  const api = services({ get: async () => {
    calls += 1;
    if (calls === 1) throw new Error('temporary failure');
    return { products: [], total: 0, nextPage: null };
  } });
  const results = await Promise.allSettled([api.getProductsPage(), api.getProductsPage()]);
  assert.equal(calls, 1);
  assert.ok(results.every((r) => r.status === 'rejected'));
  await api.getProductsPage();
  assert.equal(calls, 2);
});

test('filter options use their dedicated endpoint and share concurrent requests', async () => {
  const calls = [];
  const api = services({ get: async (path) => { calls.push(path); return { brands: ['Alpha'] }; } });
  const [first, second] = await Promise.all([api.getFilterOptions(), api.getFilterOptions()]);
  assert.deepEqual(first, second);
  assert.deepEqual(calls, ['/api/public/filter-options']);
});

test('ship-cost updates include the required city and price', async () => {
  const source = readFileSync(new URL('../src/services/productAdminService.js', import.meta.url), 'utf8')
    .replace(/^import .*;\r?\n/gm, '').replace(/export /g, '');
  let sent;
  const updateShipCost = new Function('http', 'USE_MOCK', source + '\nreturn updateShipCost;')({
    put: async (path, body) => { sent = { path, body }; },
  }, false);
  await updateShipCost(79, 35000, 'Hồ Chí Minh');
  assert.deepEqual(sent, { path: '/api/staff/ship-costs/79', body: { priceShip: 35000, city: 'Hồ Chí Minh' } });
});
