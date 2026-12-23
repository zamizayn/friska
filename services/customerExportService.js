const path = require('path');
const PDFDocument = require('pdfkit');

const FONT_DIR = path.join(__dirname, 'fonts');
// Tried in order. Customers' names come from their WhatsApp profiles, so they can be in any of these scripts
const FONT_FAMILIES = ['NotoSans', 'NotoSansMalayalam', 'NotoSansDevanagari', 'NotoSansTamil', 'NotoSansArabic'];

// fontkit 2 crashes placing marks on common Malayalam conjuncts (മ്മ, ക്ക, ഷ്ണ). The conjuncts themselves
// are still formed with this step off
const MALAYALAM_FEATURES = { abvm: false, blwm: false, mark: false, mkmk: false };

const fontFeatures = (family, text) => {
    if (family === 'NotoSansMalayalam') return MALAYALAM_FEATURES;
    // Passing any features object makes pdfkit lay out the line as a whole instead of word by word, which
    // is what puts Arabic words in the right order. It would reverse Latin letters and digits, so not for those
    if (family === 'NotoSansArabic' && !/[0-9A-Za-z]/.test(text)) return {};
    return undefined;
};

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

/**
 * Picks the font that can draw the most of `text`, and drops what it can't draw (such as emoji), which
 * would otherwise print as empty boxes. `covers(family, codePoint)` says whether a font has a character.
 */
const fitText = (text, covers) => {
    // NFKC turns the decorative letters people use in profile names (𝓐𝓼𝓱𝓪) into plain ones
    const chars = [...String(text ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim()];
    let best = { family: FONT_FAMILIES[0], kept: [] };
    for (const family of FONT_FAMILIES) {
        const kept = chars.filter(ch => covers(family, ch.codePointAt(0)));
        if (kept.length > best.kept.length) best = { family, kept };
        if (kept.length === chars.length) break;
    }
    return { family: best.family, text: best.kept.join('').replace(/ +/g, ' ').trim() };
};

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

    const fonts = {};
    for (const family of FONT_FAMILIES) {
        for (const weight of ['Regular', 'Bold']) {
            doc.registerFont(`${family}-${weight}`, path.join(FONT_DIR, `${family}-${weight}.ttf`));
        }
        doc.font(`${family}-Regular`);
        fonts[family] = doc._font.font;
    }
    const covers = (family, codePoint) => fonts[family].hasGlyphForCodePoint(codePoint);

    const useFont = (value, weight = 'Regular') => {
        const { family, text } = fitText(value, covers);
        const font = `${family}-${weight}`;
        const features = fontFeatures(family, text);
        doc.font(font);
        try {
            doc.widthOfString(text, { features });
        } catch (e) {
            // One name the font library can't lay out must not fail the whole export
            console.error('Customer PDF: could not lay out text:', e.message);
            doc.font(`NotoSans-${weight}`);
            return { font: `NotoSans-${weight}`, text: '(cannot be printed)' };
        }
        return { font, text, features };
    };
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

module.exports = { writeCustomersPdf, customerRow, fitText, describeFilters };
