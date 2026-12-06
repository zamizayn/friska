const test = require('node:test');
const assert = require('node:assert/strict');
const {
    DEFAULT_LIMIT, MAX_LIMIT, parseActivityPaging, parseBranchFilter, collectLookupIds, enrichActivityLogs,
} = require('../utils/activityFeed');

test('paging defaults to page 1 with the default page size', () => {
    assert.deepEqual(parseActivityPaging({}), { page: 1, limit: DEFAULT_LIMIT, offset: 0 });
});

test('paging computes the offset and caps the page size', () => {
    assert.deepEqual(parseActivityPaging({ page: '3', limit: '10' }), { page: 3, limit: 10, offset: 20 });
    assert.equal(parseActivityPaging({ limit: '5000' }).limit, MAX_LIMIT);
});

test('junk paging values fall back to defaults', () => {
    for (const bad of ['0', '-1', 'abc', '1.5']) {
        assert.deepEqual(parseActivityPaging({ page: bad, limit: bad }), { page: 1, limit: DEFAULT_LIMIT, offset: 0 }, bad);
    }
});

test('an empty or "all" branch means every branch', () => {
    for (const raw of [undefined, null, '', '  ', 'all', 'ALL']) {
        assert.deepEqual(parseBranchFilter(raw), { value: null }, String(raw));
    }
});

test('a branch id is parsed and junk is refused', () => {
    assert.deepEqual(parseBranchFilter('12'), { value: 12 });
    assert.deepEqual(parseBranchFilter(7), { value: 7 });
    for (const raw of ['0', '-3', 'abc', '1; drop']) assert.ok(parseBranchFilter(raw).error, raw);
});

test('lookup ids are collected once per product and category', () => {
    const logs = [
        { actionType: 'PRODUCT_VIEWED', details: { productId: 4 } },
        { actionType: 'ADDED_TO_CART', details: { productId: '4' } },
        { actionType: 'PRODUCT_VIEWED', details: { productId: 'retailer-x' } },
        { actionType: 'CATEGORY_VIEWED', details: { categoryId: 9 } },
        { actionType: 'SEARCHED', details: { query: 'milk' } },
        { actionType: 'MENU_VIEWED', details: null },
    ];
    assert.deepEqual(collectLookupIds(logs), { productIds: [4], categoryIds: [9] });
});

test('enrichment uses current names without mutating the input', () => {
    const logs = [
        { id: 1, actionType: 'PRODUCT_VIEWED', details: { productId: 4, productName: 'Old' } },
        { id: 2, actionType: 'CATEGORY_VIEWED', details: { categoryId: 9 } },
        { id: 3, actionType: 'ADDED_TO_CART', details: { productId: 99, productName: 'Deleted product' } },
        { id: 4, actionType: 'MENU_VIEWED', details: null },
    ];
    const out = enrichActivityLogs(logs, new Map([[4, 'Fresh Milk']]), new Map([[9, 'Dairy']]));
    assert.equal(out[0].details.productName, 'Fresh Milk');
    assert.equal(out[1].details.categoryName, 'Dairy');
    assert.equal(out[2].details.productName, 'Deleted product');
    assert.deepEqual(out[3].details, {});
    assert.equal(logs[0].details.productName, 'Old');
});
