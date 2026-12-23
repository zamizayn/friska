const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const PDFDocument = require('pdfkit');
const { generateOrdersReport } = require('../services/orderExportService');

const order = (id) => ({
    id, customerName: 'Asha', customerPhone: '919800000001', total: '250', deliveryFee: '20',
    paymentMethod: 'cod', paymentStatus: 'paid', createdAt: '2026-12-22T20:00:00.000Z',
    items: [{ name: 'Fish', quantity: 1 }]
});

const pageCount = async (orderCount) => {
    const orders = Array.from({ length: orderCount }, (_, i) => order(i + 1));
    const file = await generateOrdersReport(orders, { startDate: '2026-12-23', endDate: '2026-12-23' }, { name: 'Test' }, {});
    try {
        return (fs.readFileSync(file).toString('latin1').match(/\/Type \/Page\b(?!s)/g) || []).length;
    } finally {
        fs.unlinkSync(file);
    }
};

test('the footer stays on the last page of orders instead of adding empty pages', async () => {
    assert.equal(await pageCount(0), 1);
    assert.equal(await pageCount(7), 1);
    // 15 one-item orders fill the first page, and 29 fill each page after it
    assert.equal(await pageCount(15), 1);
    assert.equal(await pageCount(16), 2);
    assert.equal(await pageCount(44), 2);
    assert.equal(await pageCount(45), 3);
});

test('order times are in Indian time, whatever the server\'s time zone', async (t) => {
    const text = t.mock.method(PDFDocument.prototype, 'text');
    await pageCount(1);
    const printed = text.mock.calls.map(call => call.arguments[0]);
    assert.ok(printed.includes('23 December 2026, 1:30 AM'));
});

const printReport = async (t, orders) => {
    const text = t.mock.method(PDFDocument.prototype, 'text');
    const file = await generateOrdersReport(orders, { startDate: '2026-12-23', endDate: '2026-12-23' }, { name: 'Test' }, {});
    const pages = (fs.readFileSync(file).toString('latin1').match(/\/Type \/Page\b(?!s)/g) || []).length;
    fs.unlinkSync(file);
    const printed = text.mock.calls.map(call => String(call.arguments[0]));
    return { pages, printed, lines: printed.flatMap(value => value.split('\n')) };
};

const products = (count) => Array.from({ length: count }, (_, i) => ({ name: `Product ${i + 1}`, quantity: 2 }));

test('every product in an order is listed', async (t) => {
    const { lines } = await printReport(t, [{ ...order(1), items: products(6) }]);
    assert.deepEqual(lines.filter(line => line.startsWith('Product ')), products(6).map(p => `${p.name} x2`));
    assert.ok(!lines.some(line => / more$/.test(line)));
});

test('an order too long for one page carries on under the table heading of the next', async (t) => {
    const { pages, printed, lines } = await printReport(t, [order(1), { ...order(2), items: products(150) }, order(3)]);
    assert.deepEqual(lines.filter(line => line.startsWith('Product ')), products(150).map(p => `${p.name} x2`));
    assert.equal(pages, 3);
    assert.equal(printed.filter(value => value === 'Customer').length, pages);
    // The amount belongs to the order, so it is printed once
    assert.equal(printed.filter(value => value === '250.00').length, 3);
});
