const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const { writeProductSalesPdf, productRow, describeFilters } = require('../services/productSalesExportService');

const product = (over = {}) => ({
    id: 1, name: 'Curry Cut', price: 230, pricePerKg: 200, totalQuantity: 4, totalGrams: 1340,
    packRevenue: 920, weightRevenue: 268, shownRevenue: 1188, share: 60, ...over
});
const totals = { revenue: 1188, packs: 4, grams: 1340, packRevenue: 920, weightRevenue: 268 };
const orders = {
    codOrders: 1, onlinePaymentOrders: 0, cashReceived: 1188, accountReceived: 0, deliveryCharges: 0, completed: 1, pending: 0,
    collected: 1188, collectedOnline: 0, collectedManual: 0, collectedCounter: 1188, pendingCollection: 0, offerApplied: 0
};

const pdfOf = async (options) => {
    const out = new PassThrough();
    const chunks = [];
    out.on('data', c => chunks.push(c));
    const ended = new Promise(resolve => out.on('end', resolve));
    writeProductSalesPdf(out, { totals, orders, ...options });
    await ended;
    return Buffer.concat(chunks);
};
const pageCount = (pdf) => (pdf.toString('latin1').match(/\/Type \/Page\b(?!s)/g) || []).length;

test('a row shows the prices and amounts of its sale type', () => {
    assert.deepEqual(productRow(product(), 'all'), {
        name: 'Curry Cut', price: '₹230, ₹200/kg', packs: '4', weight: '1.340 kg',
        packRevenue: '₹920', weightRevenue: '₹268', revenue: '₹1,188', share: '60%'
    });
    assert.equal(productRow(product(), 'packed').price, '₹230');
    assert.equal(productRow(product(), 'weight').price, '₹200/kg');
    assert.equal(productRow(product({ price: 0 }), 'all').price, '₹200/kg');
});

test('the applied filters are described', () => {
    assert.equal(describeFilters({ saleType: 'all' }), 'All dates');
    assert.equal(describeFilters({ startDate: '2026-12-01', endDate: '2026-12-23', saleType: 'weight', productName: 'Curry Cut' }),
        'From 2026-12-01  |  To 2026-12-23  |  By weight only  |  Product: Curry Cut');
});

test('a PDF is made for no products, for each sale type, and over several pages', async () => {
    assert.equal(pageCount(await pdfOf({ products: [] })), 1);
    for (const saleType of ['all', 'packed', 'weight']) {
        assert.equal(pageCount(await pdfOf({ products: [product({ name: 'കോഴി ഇറച്ചി' })], filters: { saleType } })), 1);
    }
    const products = Array.from({ length: 80 }, (_, i) => product({ id: i + 1 }));
    assert.ok(pageCount(await pdfOf({ products, branchName: 'Thamarassery' })) > 1);
});
