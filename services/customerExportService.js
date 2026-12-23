const PDFDocument = require('pdfkit');
const { setUpFonts } = require('./pdfFonts');

const FILTER_LABELS = {
    all: 'All Customers',
    withOrders: 'Customers with Orders',
    most: 'Most Orders First',
    least: 'Least Orders First',
    spend: 'Highest Spend',
    spendLeast: 'Lowest Spend',
    serial: 'Serial No. (Low to High)',
    serialDesc: 'Serial No. (High to Low)',
    none: 'No Orders'
};

const COLORS = { primary: '#0f172a', secondary: '#64748b', accent: '#6366f1', border: '#e2e8f0', stripe: '#fafafa' };

const MARGIN = 36;
const PAGE_BOTTOM = 555; // Rows stop here; the page number goes below (A4 landscape is 595pt high)
const CELL_PADDING = 5;

// Widths add up to the 770pt between the margins of an A4 landscape page
const COLUMNS = [
    { key: 'serial', label: 'Serial No.', width: 58, weight: 'Bold' },
    { key: 'name', label: 'Name', width: 140, weight: 'Bold' },
    { key: 'phone', label: 'Phone', width: 88 },
    { key: 'orders', label: 'Orders', width: 46, align: 'right' },
    { key: 'spend', label: 'Total Spend', width: 78, align: 'right' },
    { key: 'days', label: 'Days Without Order', width: 94, align: 'right' },
    { key: 'lastActive', label: 'Last Active', width: 104 },
    { key: 'note', label: 'Note', width: 162 }
];
const TABLE_WIDTH = COLUMNS.reduce((sum, c) => sum + c.width, 0);

const formatIST = (value) => new Date(value).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true
});

/** The text shown in each column for one customer. The serial number belongs to the customer, not the row. */
const customerRow = (c) => ({
    serial: c.serialNumber == null ? '-' : String(c.serialNumber),
    name: c.name || 'Anonymous User',
    phone: c.phone ? `+${c.phone}` : '-',
    orders: String(c.orderCount ?? 0),
    spend: `₹${Number(c.totalSpend || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    days: c.daysSinceLastOrder == null ? 'Never ordered' : String(c.daysSinceLastOrder),
    lastActive: c.lastInteraction ? formatIST(c.lastInteraction) : '-',
    note: c.customerNote || ''
});

const describeFilters = ({ orderFilter, startDate, endDate, search }) => {
    const parts = [FILTER_LABELS[orderFilter] || FILTER_LABELS.all];
    if (startDate) parts.push(`From ${startDate}`);
    if (endDate) parts.push(`To ${endDate}`);
    if (search) parts.push(`Phone contains "${search}"`);
    return parts.join('  |  ');
};

/**
 * Writes the customer list as a PDF to `out` (the HTTP response). Pages are sent as they are finished and
 * the event loop gets a turn between batches, so a long list doesn't hold up WhatsApp webhooks.
 */
const writeCustomersPdf = async (out, { customers, total, filters = {}, branchName }) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0, info: { Title: 'Customers' } });
    let closed = false;
    out.on('close', () => { closed = true; });
    doc.pipe(out);

    const useFont = setUpFonts(doc);
    const cellOptions = (col, features) => ({ width: col.width - CELL_PADDING * 2, align: col.align || 'left', features });

    let pageNumber = 1;
    const drawPageNumber = () => {
        doc.font('NotoSans-Regular').fontSize(8).fillColor(COLORS.secondary)
            .text(`Page ${pageNumber}`, MARGIN, 568, { width: TABLE_WIDTH, align: 'center' });
    };

    const drawTableHeader = (y) => {
        doc.rect(MARGIN, y, TABLE_WIDTH, 20).fill(COLORS.accent);
        doc.font('NotoSans-Bold').fontSize(7.5).fillColor('#ffffff');
        let x = MARGIN;
        for (const col of COLUMNS) {
            doc.text(col.label, x + CELL_PADDING, y + 5, { ...cellOptions(col), lineBreak: false });
            x += col.width;
        }
        return y + 20;
    };

    // Title block
    const { text: title, features: titleFeatures } = useFont(branchName ? `Customers - ${branchName}` : 'Customers', 'Bold');
    doc.fontSize(18).fillColor(COLORS.primary).text(title, MARGIN, 30, { width: 500, height: 26, ellipsis: true, features: titleFeatures });
    const { text: filterLine } = useFont(describeFilters(filters));
    doc.fontSize(9).fillColor(COLORS.secondary).text(filterLine, MARGIN, 58, { width: 500, height: 14, ellipsis: true });
    const countLine = total > customers.length ? `First ${customers.length} of ${total} customers` : `${customers.length} customers`;
    doc.font('NotoSans-Regular')
        .text(`Generated ${formatIST(new Date())}`, MARGIN + 510, 36, { width: 260, align: 'right' })
        .text(countLine, MARGIN + 510, 58, { width: 260, align: 'right' });

    let y = drawTableHeader(82);

    for (let i = 0; i < customers.length; i++) {
        if (i % 50 === 49) await new Promise(resolve => setImmediate(resolve));
        if (closed) return; // The download was cancelled

        const row = customerRow(customers[i]);
        doc.fontSize(8);
        let height = 0;
        const cells = COLUMNS.map(col => {
            let cell = useFont(row[col.key], col.weight);
            // A name made only of emoji leaves nothing to print
            if (col.key === 'name' && !cell.text) cell = useFont('Anonymous User', col.weight);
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

        if (i % 2 === 0) doc.rect(MARGIN, y, TABLE_WIDTH, height).fill(COLORS.stripe);
        doc.moveTo(MARGIN, y + height).lineTo(MARGIN + TABLE_WIDTH, y + height).lineWidth(0.5).strokeColor(COLORS.border).stroke();

        let x = MARGIN;
        doc.fontSize(8).fillColor(COLORS.primary);
        for (const { col, text, font, features } of cells) {
            if (text) doc.font(font).text(text, x + CELL_PADDING, y + 4, cellOptions(col, features));
            x += col.width;
        }
        y += height;
    }

    if (customers.length === 0) {
        doc.font('NotoSans-Regular').fontSize(10).fillColor(COLORS.secondary)
            .text('No customers match this filter.', MARGIN, y + 20, { width: TABLE_WIDTH, align: 'center' });
    }
    drawPageNumber();
    doc.end();
};

module.exports = { writeCustomersPdf, customerRow, describeFilters };
