const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const { writeCustomersPdf, customerRow, describeFilters } = require('../services/customerExportService');
const { fitText } = require('../services/pdfFonts');

const customer = (over = {}) => ({
    id: 27654, serialNumber: 72, name: 'Asha', phone: '919800000001', orderCount: 3, totalSpend: '123456.5',
    daysSinceLastOrder: 0, lastInteraction: '2026-12-22T20:00:00.000Z', customerNote: null, ...over
});

const pdfOf = async (options) => {
    const out = new PassThrough();
    const chunks = [];
    out.on('data', c => chunks.push(c));
    const ended = new Promise(resolve => out.on('end', resolve));
    await writeCustomersPdf(out, options);
    await ended;
    return Buffer.concat(chunks);
};
const pageCount = (pdf) => (pdf.toString('latin1').match(/\/Type \/Page\b(?!s)/g) || []).length;

test("the serial number is the customer's own number, not the id or the row's position", () => {
    assert.equal(customerRow(customer()).serial, '72');
    assert.equal(customerRow(customer({ serialNumber: null })).serial, '-');
});

test('a row shows rupees, Indian time and a customer who never ordered', () => {
    const row = customerRow(customer({ daysSinceLastOrder: null }));
    assert.equal(row.spend, '₹1,23,456.50');
    assert.match(row.lastActive, /^23 Dec 2026/);
    assert.equal(row.days, 'Never ordered');
    assert.equal(customerRow(customer()).days, '0');
    assert.equal(customerRow(customer({ name: '' })).name, 'Anonymous User');
});

test('text uses the font that can draw it and drops what none can', () => {
    const covers = (family, cp) => cp < 0x80 || (family === 'NotoSansMalayalam' && cp >= 0xD00 && cp <= 0xD7F);
    assert.deepEqual(fitText('Asha 🌸 K', covers), { family: 'NotoSans', text: 'Asha K' });
    assert.deepEqual(fitText('ആശ K', covers), { family: 'NotoSansMalayalam', text: 'ആശ K' });
    assert.deepEqual(fitText('𝓐𝓼𝓱𝓪', covers), { family: 'NotoSans', text: 'Asha' });
    assert.deepEqual(fitText('🌸', covers), { family: 'NotoSans', text: '' });
});

test('the applied filters are described', () => {
    assert.equal(describeFilters({}), 'All Customers');
    assert.equal(describeFilters({ orderFilter: 'spend', startDate: '2026-12-01', search: '98' }),
        'Highest Spend  |  From 2026-12-01  |  Phone contains "98"');
    assert.equal(describeFilters({ orderFilter: 'serial' }), 'Serial No. (Low to High)');
});

test('a PDF is made for no customers, and continues over several pages', async () => {
    const empty = await pdfOf({ customers: [], total: 0 });
    assert.equal(empty.subarray(0, 5).toString(), '%PDF-');
    assert.equal(pageCount(empty), 1);

    const customers = Array.from({ length: 100 }, (_, i) => customer({ id: i + 1 }));
    assert.ok(pageCount(await pdfOf({ customers, total: 100 })) > 1);
});

test('Malayalam names with conjuncts are laid out, not replaced', async (t) => {
    const logged = t.mock.method(console, 'error', () => {});
    const customers = ['കൃഷ്ണൻ', 'മുഹമ്മദ്', 'ലക്ഷ്മി', 'राजेश', 'முத்து', 'محمد'].map((name, i) => customer({ id: i + 1, name, customerNote: name }));
    assert.equal(pageCount(await pdfOf({ customers, total: customers.length, branchName: 'മുഹമ്മ' })), 1);
    assert.equal(logged.mock.callCount(), 0);
});
