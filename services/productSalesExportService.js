const PDFDocument = require('pdfkit');
const { formatGrams } = require('../utils/weightSale');
const { setUpFonts } = require('./pdfFonts');

const COLORS = { primary: '#0f172a', secondary: '#64748b', accent: '#6366f1', border: '#e2e8f0', stripe: '#fafafa' };

const MARGIN = 36;
const WIDTH = 523; // Between the margins of an A4 page, 595pt wide
const PAGE_BOTTOM = 790; // Rows stop here; the page number goes below (A4 is 842pt high)
const CELL_PADDING = 5;
const HEADER_HEIGHT = 28;
const BOX = { height: 37, gap: 8 };

const SALE_TYPE_LABELS = { packed: 'Packed only', weight: 'By weight only' };

const rupees = (amount) => `₹${Math.round(amount || 0).toLocaleString('en-IN')}`;
const orderRupees = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const formatIST = (value) => new Date(value).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true
});

// Column widths add up to WIDTH. As on the page, the sale type decides which columns there are
const columnsFor = (saleType) => saleType === 'all' ? [
    { key: 'name', label: 'Product', width: 128, weight: 'Bold' },
    { key: 'price', label: 'Price', width: 80, align: 'right' },
    { key: 'packs', label: 'Packs Sold', width: 46, align: 'right' },
    { key: 'weight', label: 'Weight Sold', width: 62, align: 'right' },
    { key: 'packRevenue', label: 'Pack Revenue', width: 56, align: 'right' },
    { key: 'weightRevenue', label: 'Weight Revenue', width: 56, align: 'right' },
    { key: 'revenue', label: 'Total', width: 56, align: 'right', weight: 'Bold' },
    { key: 'share', label: 'Share', width: 39, align: 'right' }
] : [
    { key: 'name', label: 'Product', width: 223, weight: 'Bold' },
    { key: 'price', label: 'Price', width: 80, align: 'right' },
    saleType === 'weight'
        ? { key: 'weight', label: 'Weight Sold', width: 80, align: 'right' }
        : { key: 'packs', label: 'Packs Sold', width: 80, align: 'right' },
    { key: 'revenue', label: 'Revenue', width: 90, align: 'right', weight: 'Bold' },
    { key: 'share', label: 'Share', width: 50, align: 'right' }
];

/** The text shown in each column for one product */
const productRow = (p, saleType) => {
    const perKg = p.pricePerKg == null ? null : `₹${p.pricePerKg}/kg`;
    // A product sold only by weight has no pack price
    const perPack = Number(p.price) > 0 || !perKg ? `₹${p.price ?? 0}` : null;
    return {
        name: p.name || `Product ${p.id}`,
        price: [saleType !== 'weight' && perPack, saleType !== 'packed' && perKg].filter(Boolean).join(', ') || '-',
        packs: String(p.totalQuantity),
        weight: p.totalGrams > 0 ? formatGrams(p.totalGrams) : '0',
        packRevenue: rupees(p.packRevenue),
        weightRevenue: rupees(p.weightRevenue),
        revenue: rupees(p.shownRevenue),
        share: `${p.share}%`
    };
};

// The same cards as at the top of the Product Sales page
const salesBoxes = (totals, saleType) => {
    const average = [
        saleType !== 'weight' && `${rupees(totals.packs > 0 ? totals.packRevenue / totals.packs : 0)} per pack`,
        saleType !== 'packed' && `${rupees(totals.grams > 0 ? totals.weightRevenue / (totals.grams / 1000) : 0)} per kg`
    ].filter(Boolean).join(', ');
    return [
        { label: 'Total Revenue', value: rupees(totals.revenue), color: '#6366f1', bg: '#e0e7ff' },
        saleType !== 'weight' && { label: 'Packs Sold', value: totals.packs.toLocaleString('en-IN'), color: '#10b981', bg: '#dcfce7' },
        saleType !== 'packed' && { label: 'Weight Sold', value: formatGrams(totals.grams), color: '#c2410c', bg: '#fff7ed' },
        { label: 'Avg. Price', value: average, color: '#b45309', bg: '#fef3c7', size: average.includes(',') ? 8 : 11 }
    ].filter(Boolean);
};

// The same cards as on the Orders page
const orderBoxes = (s) => [
    [
        { label: 'Cash on Delivery Orders', value: String(s.codOrders), color: '#b45309', bg: '#fef3c7' },
        { label: 'Online Payment Orders', value: String(s.onlinePaymentOrders), color: '#0e7490', bg: '#ecfeff' },
        { label: 'Cash Received', value: orderRupees(s.cashReceived), color: '#b45309', bg: '#fef3c7' },
        { label: 'Account Received', value: orderRupees(s.accountReceived), color: '#0e7490', bg: '#ecfeff' },
        { label: 'Delivery Charges', value: orderRupees(s.deliveryCharges), color: '#0f766e', bg: '#ccfbf1' }
    ],
    [
        { label: 'Completed Orders', value: String(s.completed), color: '#10b981', bg: '#dcfce7' },
        { label: 'Pending Orders', value: String(s.pending), color: '#b45309', bg: '#fef3c7' },
        { label: 'Collected Amount', value: orderRupees(s.collected), color: '#6366f1', bg: '#e0e7ff' },
        { label: 'Online Orders Received', value: orderRupees(s.collectedOnline), color: '#1d4ed8', bg: '#eff6ff' }
    ],
    [
        { label: 'Manual Orders Received', value: orderRupees(s.collectedManual), color: '#c2410c', bg: '#fff7ed' },
        { label: 'Counter Sales Received', value: orderRupees(s.collectedCounter), color: '#6d28d9', bg: '#f5f3ff' },
        { label: 'Pending Collection', value: orderRupees(s.pendingCollection), color: '#ef4444', bg: '#fee2e2' },
        { label: 'Offer Applied', value: orderRupees(s.offerApplied), color: '#c2410c', bg: '#ffedd5' }
    ]
];

const describeFilters = ({ startDate, endDate, saleType, productName }) => [
    startDate && `From ${startDate}`,
    endDate && `To ${endDate}`,
    !startDate && !endDate && 'All dates',
    SALE_TYPE_LABELS[saleType],
    productName && `Product: ${productName}`
].filter(Boolean).join('  |  ');

/**
 * Writes the Product Sales page as a PDF to `out` (the HTTP response): its cards, the order cards for
 * the same dates and branch, and every product in `products`. `products` and `totals` come from
 * viewProductSales, `orders` from getOrderSummary.
 */
const writeProductSalesPdf = (out, { products, totals, orders, filters = {}, branchName }) => {
    const saleType = filters.saleType || 'all';
    const columns = columnsFor(saleType);
    const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: 'Product Sales' } });
    doc.pipe(out);
    const useFont = setUpFonts(doc);
    const cellOptions = (col, features) => ({ width: col.width - CELL_PADDING * 2, align: col.align || 'left', features });

    let pageNumber = 1;
    const drawPageNumber = () => {
        doc.font('NotoSans-Regular').fontSize(8).fillColor(COLORS.secondary)
            .text(`Page ${pageNumber}`, MARGIN, 806, { width: WIDTH, align: 'center' });
    };

    const drawBoxes = (boxes, y) => {
        const width = (WIDTH - (boxes.length - 1) * BOX.gap) / boxes.length;
        boxes.forEach(({ label, value, color, bg, size = 11 }, i) => {
            const x = MARGIN + i * (width + BOX.gap);
            doc.roundedRect(x, y, width, BOX.height, 6).fill(bg);
            doc.font('NotoSans-Bold').fontSize(size).fillColor(color).text(value, x, y + 5 + (11 - size) / 2, { width, align: 'center', lineBreak: false });
            doc.font('NotoSans-Regular').fontSize(7.5).fillColor(COLORS.secondary).text(label, x, y + 21, { width, align: 'center', lineBreak: false });
        });
        return y + BOX.height + BOX.gap;
    };

    const drawTableHeader = (y) => {
        doc.rect(MARGIN, y, WIDTH, HEADER_HEIGHT).fill(COLORS.accent);
        doc.font('NotoSans-Bold').fontSize(7.5).fillColor('#ffffff');
        let x = MARGIN;
        for (const col of columns) {
            const height = doc.heightOfString(col.label, cellOptions(col));
            doc.text(col.label, x + CELL_PADDING, y + (HEADER_HEIGHT - height) / 2, cellOptions(col));
            x += col.width;
        }
        return y + HEADER_HEIGHT;
    };

    // Title block
    const title = useFont(branchName ? `Product Sales - ${branchName}` : 'Product Sales', 'Bold');
    doc.fontSize(18).fillColor(COLORS.primary).text(title.text, MARGIN, 30, { width: 350, height: 26, ellipsis: true, features: title.features });
    const filterLine = useFont(describeFilters(filters));
    doc.fontSize(9).fillColor(COLORS.secondary).text(filterLine.text, MARGIN, 58, { width: 350, height: 14, ellipsis: true, features: filterLine.features });
    doc.font('NotoSans-Regular')
        .text(`Generated ${formatIST(new Date())}`, MARGIN + 353, 36, { width: 170, align: 'right' })
        .text(`${products.length} ${products.length === 1 ? 'product' : 'products'}`, MARGIN + 353, 58, { width: 170, align: 'right' });

    let y = drawBoxes(salesBoxes(totals, saleType), 84);
    doc.font('NotoSans-Bold').fontSize(10).fillColor(COLORS.primary).text('Orders', MARGIN, y + 4);
    y += 22;
    for (const row of orderBoxes(orders)) y = drawBoxes(row, y);
    y = drawTableHeader(y + 8);

    products.forEach((product, i) => {
        const row = productRow(product, saleType);
        doc.fontSize(8);
        let height = 0;
        const cells = columns.map(col => {
            const cell = useFont(row[col.key], col.weight);
            if (cell.text) height = Math.max(height, doc.heightOfString(cell.text, cellOptions(col, cell.features)));
            return { col, ...cell };
        });
        height += 8;

        if (y + height > PAGE_BOTTOM) {
            drawPageNumber();
            doc.addPage();
            pageNumber++;
            y = drawTableHeader(MARGIN);
        }

        if (i % 2 === 0) doc.rect(MARGIN, y, WIDTH, height).fill(COLORS.stripe);
        doc.moveTo(MARGIN, y + height).lineTo(MARGIN + WIDTH, y + height).lineWidth(0.5).strokeColor(COLORS.border).stroke();

        let x = MARGIN;
        doc.fontSize(8).fillColor(COLORS.primary);
        for (const { col, text, font, features } of cells) {
            if (text) doc.font(font).text(text, x + CELL_PADDING, y + 4, cellOptions(col, features));
            x += col.width;
        }
        y += height;
    });

    if (products.length === 0) {
        doc.font('NotoSans-Regular').fontSize(10).fillColor(COLORS.secondary)
            .text('No products match these filters.', MARGIN, y + 20, { width: WIDTH, align: 'center' });
    }
    drawPageNumber();
    doc.end();
};

module.exports = { writeProductSalesPdf, productRow, describeFilters };
