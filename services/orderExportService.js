const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { isWeighed, quantityLabel } = require('../utils/weightSale');

const fontDir = path.join(__dirname, 'fonts');
const fontRegular = path.join(fontDir, 'NotoSans-Regular.ttf');
const fontBold = path.join(fontDir, 'NotoSans-Bold.ttf');
const fontArabicRegular = path.join(fontDir, 'NotoSansArabic-Regular.ttf');
const fontArabicBold = path.join(fontDir, 'NotoSansArabic-Bold.ttf');

const hasArabic = (text) => /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);

const stripEmoji = (text) => text.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}\u{2300}-\u{23FF}\u{2B50}\u{2934}\u{2935}\u{25AA}\u{25AB}\u{25FB}\u{25FC}\u{25FD}\u{25FE}\u{2B1B}\u{2B1C}\u{25FC}]/gu, '').trim();

const pickFont = (doc, weight, text) => {
    const clean = stripEmoji(text || '');
    if (hasArabic(clean)) {
        doc.font(weight === 'bold' ? 'Arabic-Bold' : 'Arabic-Regular');
    } else {
        doc.font(weight === 'bold' ? 'Custom-Bold' : 'Custom-Regular');
    }
    return clean;
};

const formatISTDate = (dateStr) => {
    const d = new Date(dateStr);
    const istOffset = 5.5 * 60 * 60 * 1000;
    const ist = new Date(d.getTime() + istOffset);
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const day = ist.getUTCDate();
    const month = months[ist.getUTCMonth()];
    const year = ist.getUTCFullYear();
    let hours = ist.getUTCHours();
    const minutes = ist.getUTCMinutes().toString().padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${day} ${month} ${year}, ${hours}:${minutes} ${ampm}`;
};

const getItemLines = (order) => {
    const lines = [];
    const items = order.items || [];
    for (const item of items) {
        if (item.isCatalog && item.description) {
            const descLines = item.description.split('\n');
            for (const line of descLines) {
                const trimmed = line.trim();
                if (!trimmed) continue;
                const regex = /(.+?)\s+x\s*(\d+)/i;
                const match = trimmed.match(regex);
                if (match) {
                    const name = match[1].replace(/^[•\-*]\s*/, '').trim();
                    const qty = parseInt(match[2], 10);
                    lines.push(`${name} x${qty}`);
                }
            }
        } else {
            lines.push(`${item.name || 'Item'} ${isWeighed(item) ? '' : 'x'}${quantityLabel(item)}`);
        }
    }
    return lines;
};

const generateOrdersReport = async (orders, filters, branch, summary) => {
    return new Promise((resolve, reject) => {
        try {
            const doc = new PDFDocument({
                margin: 50,
                size: 'A4',
                bufferPages: true
            });

            const filename = `orders_report_${Date.now()}.pdf`;
            const tempDir = path.join(__dirname, '../temp');
            const filePath = path.join(tempDir, filename);

            if (!fs.existsSync(tempDir)) {
                fs.mkdirSync(tempDir, { recursive: true });
            }

            const stream = fs.createWriteStream(filePath);
            doc.pipe(stream);

            doc.registerFont('Custom-Regular', fontRegular);
            doc.registerFont('Custom-Bold', fontBold);
            doc.registerFont('Arabic-Regular', fontArabicRegular);
            doc.registerFont('Arabic-Bold', fontArabicBold);

            const primaryColor = '#0f172a';
            const secondaryColor = '#64748b';
            const accentColor = '#6366f1';
            const successColor = '#10b981';
            const warningColor = '#f59e0b';
            const dangerColor = '#ef4444';
            const borderColor = '#e2e8f0';
            const lightBg = '#f8fafc';

            summary = summary || {};
            const totalSales = summary.totalSales ?? 0;
            const offerApplied = summary.offerApplied ?? 0;
            const balanceInHand = summary.balanceInHand ?? 0;
            const pendingPayment = summary.pendingPayment ?? 0;
            const deliveryFees = summary.deliveryFees ?? 0;

            doc.rect(0, 0, doc.page.width, 12).fill(accentColor);

            const logoPath = path.join(__dirname, '../wstore_admin/src/assets/logo.png');
            let logoExists = false;
            try {
                if (fs.existsSync(logoPath)) logoExists = true;
            } catch (e) {}

            let headerY = 75;
            if (logoExists) {
                doc.image(logoPath, 50, 30, { height: 50 });
                headerY = 95;
            }

            const titleLine = branch ? `ORDERS REPORT — ${branch.name}` : 'ORDERS REPORT';
            pickFont(doc, 'bold', titleLine);
            doc.fillColor(primaryColor).fontSize(20).text(titleLine, 50, headerY);

            let subtitleY = headerY + 25;

            const dateParts = [];
            if (filters.startDate) dateParts.push(`From: ${filters.startDate}`);
            if (filters.endDate) dateParts.push(`To: ${filters.endDate}`);
            if (dateParts.length > 0) {
                pickFont(doc, 'regular', dateParts.join('  |  '));
                doc.fontSize(10).fillColor(secondaryColor).text(dateParts.join('  |  '), 50, subtitleY, { width: 250 });
                subtitleY += 16;
            }
            if (filters.status) {
                pickFont(doc, 'regular', filters.status);
                doc.fontSize(10).fillColor(secondaryColor).text(`Status: ${filters.status}`, 50, subtitleY, { width: 250 });
            }

            const rightColY = 45;
            pickFont(doc, 'regular', '');
            doc.fontSize(10).fillColor(secondaryColor);
            const genDate = formatISTDate(new Date().toISOString());
            doc.text(`Generated: ${genDate}`, 300, rightColY, { align: 'right', width: 245 });
            doc.text(`Total Orders: ${orders.length}`, 300, rightColY + 14, { align: 'right', width: 245 });

            doc.moveTo(50, 140).lineTo(545, 140).lineWidth(1).strokeColor(borderColor).stroke();

            const summaryY = 165;
            const boxW = 90;
            const boxGap = 11;
            const boxH = 65;
            const startX = 50;

            // Cancelled orders are neither sales nor money still to be collected
            const cancelledOnly = filters.status === 'cancelled';
            const summaryData = [
                { label: cancelledOnly ? 'Cancelled Value' : 'Total Sales', value: `Rs. ${totalSales.toLocaleString('en-IN')}`, color: accentColor, bg: '#e0e7ff' },
                { label: 'Offer Applied', value: `Rs. ${offerApplied.toLocaleString('en-IN')}`, color: warningColor, bg: '#fef3c7' },
                { label: 'Balance in Hand', value: `Rs. ${balanceInHand.toLocaleString('en-IN')}`, color: successColor, bg: '#dcfce7' },
                { label: cancelledOnly ? 'Not Collected' : 'Pending Payment', value: `Rs. ${pendingPayment.toLocaleString('en-IN')}`, color: dangerColor, bg: '#fee2e2' },
                { label: 'Delivery Fees', value: `Rs. ${deliveryFees.toLocaleString('en-IN')}`, color: primaryColor, bg: '#f1f5f9' }
            ];

            summaryData.forEach((item, i) => {
                const x = startX + i * (boxW + boxGap);
                doc.roundedRect(x, summaryY, boxW, boxH, 8).fill(item.bg);
                pickFont(doc, 'bold', item.value);
                doc.fillColor(item.color).fontSize(11).text(item.value, x, summaryY + 10, { width: boxW, align: 'center' });
                pickFont(doc, 'regular', item.label);
                doc.fillColor(secondaryColor).fontSize(8).text(item.label, x, summaryY + 35, { width: boxW, align: 'center' });
            });

            // Amount received (paid orders), split by where the order came from
            const sourceY = summaryY + boxH + 10;
            const sourceBoxW = (495 - boxGap) / 2;
            const sourceBoxH = 30;
            [
                { label: 'Online Orders Received', value: summary.onlineReceived ?? 0, color: '#1d4ed8', bg: '#eff6ff' },
                { label: 'Manual & Counter Received', value: summary.manualReceived ?? 0, color: '#c2410c', bg: '#fff7ed' }
            ].forEach((item, i) => {
                const x = startX + i * (sourceBoxW + boxGap);
                const value = `Rs. ${item.value.toLocaleString('en-IN')}`;
                doc.roundedRect(x, sourceY, sourceBoxW, sourceBoxH, 8).fill(item.bg);
                pickFont(doc, 'regular', item.label);
                doc.fillColor(secondaryColor).fontSize(9).text(item.label, x + 14, sourceY + 10, { width: sourceBoxW / 2 });
                pickFont(doc, 'bold', value);
                doc.fillColor(item.color).fontSize(11).text(value, x + sourceBoxW / 2, sourceY + 9, { width: sourceBoxW / 2 - 14, align: 'right' });
            });

            // The same split by payment method as the cards on the Orders page
            const paymentY = sourceY + sourceBoxH + 10;
            const paymentBoxW = (495 - 3 * boxGap) / 4;
            const paymentBoxH = 44;
            [
                { label: 'Cash on Delivery Orders', value: String(summary.codOrders ?? 0), color: '#b45309', bg: '#fef3c7' },
                { label: 'Online Payment Orders', value: String(summary.onlinePaymentOrders ?? 0), color: '#0e7490', bg: '#ecfeff' },
                { label: 'Cash on Delivery Received', value: `Rs. ${(summary.codReceived ?? 0).toLocaleString('en-IN')}`, color: '#b45309', bg: '#fef3c7' },
                { label: 'Online Payment Received', value: `Rs. ${(summary.onlinePaymentReceived ?? 0).toLocaleString('en-IN')}`, color: '#0e7490', bg: '#ecfeff' }
            ].forEach((item, i) => {
                const x = startX + i * (paymentBoxW + boxGap);
                doc.roundedRect(x, paymentY, paymentBoxW, paymentBoxH, 8).fill(item.bg);
                pickFont(doc, 'bold', item.value);
                doc.fillColor(item.color).fontSize(11).text(item.value, x, paymentY + 7, { width: paymentBoxW, align: 'center' });
                pickFont(doc, 'regular', item.label);
                doc.fillColor(secondaryColor).fontSize(8).text(item.label, x, paymentY + 26, { width: paymentBoxW, align: 'center' });
            });

            let tableTop = paymentY + paymentBoxH + 25;

            const tableHeader = ['#', 'Customer', 'Phone', 'Items', 'Delivery', 'Amount', 'Payment', 'Date & Time'];
            const colWidths = [30, 62, 58, 90, 46, 55, 50, 104];
            const colStarts = [];
            let curX = 50;
            colWidths.forEach((w) => {
                colStarts.push(curX);
                curX += w;
            });

            const drawTableHeader = (yPos) => {
                doc.roundedRect(50, yPos, 495, 24, 4).fill(accentColor);
                doc.moveTo(50, yPos + 24).lineTo(545, yPos + 24).lineWidth(1).strokeColor(accentColor).stroke();

                pickFont(doc, 'bold', '');
                doc.fontSize(8).fillColor('#ffffff');
                tableHeader.forEach((h, i) => {
                    const align = i === 0 || i === 3 || i === 4 || i === 5 ? 'center' : 'left';
                    doc.text(h, colStarts[i] + 4, yPos + 7, { width: colWidths[i] - 8, align });
                });
            };

            drawTableHeader(tableTop);

            let currentY = tableTop + 32;

            orders.forEach((order, index) => {
                if (currentY > 720) {
                    doc.addPage();
                    currentY = 50;
                    drawTableHeader(currentY);
                    currentY += 32;
                }

                const customerName = order.customer?.name || order.customerName || 'Guest';
                const phone = order.customerPhone || '-';
                const total = parseFloat(order.total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 });
                const deliveryFee = parseFloat(order.deliveryFee || 0);
                const deliveryText = order.fulfilmentType === 'pickup' ? 'Pickup' : deliveryFee > 0 ? deliveryFee.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-';
                const paymentMethod = order.paymentMethod || '-';
                const paymentStatus = order.paymentStatus || 'unpaid';
                const dateStr = order.createdAt ? formatISTDate(order.createdAt) : '-';

                const itemLines = getItemLines(order);
                const displayItems = itemLines.slice(0, 3);
                if (itemLines.length > 3) {
                    displayItems.push(`+${itemLines.length - 3} more`);
                }
                const itemsText = displayItems.join('\n');

                // Measured rather than counted: a long name with its weight wraps onto a second line
                pickFont(doc, 'regular', itemsText);
                doc.fontSize(6.5);
                const itemsH = doc.heightOfString(itemsText, { width: colWidths[3] - 8, lineGap: 1 });
                const rowH = Math.max(22, itemsH + 8);

                if (currentY + rowH > 720) {
                    doc.addPage();
                    currentY = 50;
                    drawTableHeader(currentY);
                    currentY += 32;
                }

                if (index % 2 === 0) {
                    doc.rect(50, currentY - 4, 495, rowH).fill('#fafafa');
                }

                // Row border
                doc.moveTo(50, currentY + rowH - 4).lineTo(545, currentY + rowH - 4).lineWidth(0.5).strokeColor(borderColor).stroke();

                // Order ID
                pickFont(doc, 'regular', '#');
                doc.fontSize(8).fillColor(primaryColor);
                doc.text(`#${order.id}`, colStarts[0] + 2, currentY, { width: colWidths[0] - 4, align: 'center' });

                // Customer
                const safeName = pickFont(doc, 'bold', customerName);
                doc.fontSize(7.5);
                doc.text(safeName.substring(0, 16), colStarts[1] + 4, currentY, { width: colWidths[1] - 8 });

                // Phone
                pickFont(doc, 'regular', phone);
                doc.fontSize(7).fillColor(secondaryColor);
                doc.text(phone, colStarts[2] + 4, currentY, { width: colWidths[2] - 8 });

                // Items
                pickFont(doc, 'regular', itemsText);
                doc.fontSize(6.5).fillColor(primaryColor);
                doc.text(itemsText, colStarts[3] + 4, currentY, { width: colWidths[3] - 8, lineGap: 1 });

                // Delivery fee
                pickFont(doc, 'regular', '');
                doc.fontSize(7).fillColor(secondaryColor);
                doc.text(deliveryText, colStarts[4] + 2, currentY, { width: colWidths[4] - 4, align: 'center' });

                // Amount
                pickFont(doc, 'bold', '');
                doc.fontSize(8).fillColor(primaryColor);
                doc.text(total, colStarts[5] + 2, currentY, { width: colWidths[5] - 4, align: 'center' });

                // Payment status
                const pmtColor = paymentStatus === 'paid' ? successColor : warningColor;
                const pmtLabel = paymentStatus === 'paid' && order.collectedVia
                    ? `Paid (${order.collectedVia.charAt(0).toUpperCase() + order.collectedVia.slice(1)})`
                    : paymentStatus.charAt(0).toUpperCase() + paymentStatus.slice(1);
                pickFont(doc, 'bold', pmtLabel);
                doc.fontSize(7).fillColor(pmtColor);
                doc.text(pmtLabel, colStarts[6] + 2, currentY, { width: colWidths[6] - 4, align: 'center' });

                // Date & Time
                pickFont(doc, 'regular', dateStr);
                doc.fontSize(6.5).fillColor(secondaryColor);
                doc.text(dateStr, colStarts[7] + 2, currentY, { width: colWidths[7] - 4, align: 'center' });

                currentY += rowH;
            });

            if (orders.length > 0) {
                doc.moveTo(50, currentY - 5).lineTo(545, currentY - 5).lineWidth(1).strokeColor(borderColor).stroke();
            }

            // The footer sits in the bottom margin, where pdfkit would otherwise start a new page for each line
            doc.page.margins.bottom = 0;
            const footerY = doc.page.height - 60;
            doc.moveTo(50, footerY - 10).lineTo(545, footerY - 10).lineWidth(1).strokeColor(borderColor).stroke();
            pickFont(doc, 'regular', '');
            doc.fillColor(secondaryColor).fontSize(8).text('Friska - Automated Orders Report', 50, footerY, { align: 'center' });
            doc.fontSize(7).text(`Generated on ${formatISTDate(new Date().toISOString())} | ${orders.length} orders`, 50, footerY + 12, { align: 'center' });

            doc.end();

            stream.on('finish', () => resolve(filePath));
            stream.on('error', (err) => reject(err));
        } catch (e) {
            reject(e);
        }
    });
};

module.exports = { generateOrdersReport };
