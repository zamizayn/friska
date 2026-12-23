const { isWeighed, itemGrams, weighedLineTotal } = require('./weightSale');

const readItems = (order) => typeof order.items === 'string' ? JSON.parse(order.items) : order.items;

/**
 * Sales per product, with pieces and weight kept apart: Map of product id ->
 * { totalQuantity, totalGrams, packRevenue, weightRevenue }. An order's discount is spread over its
 * lines in proportion to their amounts.
 */
const summariseProductSales = (orders) => {
    const sales = new Map();
    for (const order of orders) {
        const items = readItems(order);
        if (!Array.isArray(items)) continue;

        const amountOf = (item) => isWeighed(item) ? weighedLineTotal(item) : (item.price || 0) * (item.quantity || 0);
        const subtotal = order.subtotalBeforeTax || items.reduce((sum, item) => sum + amountOf(item), 0);
        const discountRatio = order.discountAmount > 0 && subtotal > 0
            ? Math.min(order.discountAmount / subtotal, 1)
            : 0;

        for (const item of items) {
            if (!item.id) continue;
            if (!sales.has(item.id)) sales.set(item.id, { totalQuantity: 0, totalGrams: 0, packRevenue: 0, weightRevenue: 0 });
            const entry = sales.get(item.id);
            const revenue = amountOf(item) * (1 - discountRatio);
            if (isWeighed(item)) {
                entry.totalGrams += itemGrams(item);
                entry.weightRevenue += revenue;
            } else {
                entry.totalQuantity += (item.quantity || 0);
                entry.packRevenue += revenue;
            }
        }
    }
    return sales;
};

/**
 * What the Product Sales page shows for its sale type ('all', 'packed' or 'weight') and product filter:
 * { products, totals }, best sellers first. As on the page, the totals and shares cover every product of
 * that sale type, whichever product is picked. wstore_admin/src/pages/ProductSales.jsx does the same.
 */
const viewProductSales = (rows, { saleType = 'all', productId } = {}) => {
    const showPacks = saleType !== 'weight';
    const showWeight = saleType !== 'packed';
    const typed = rows
        .map(p => ({ ...p, shownRevenue: (showPacks ? p.packRevenue : 0) + (showWeight ? p.weightRevenue : 0) }))
        .filter(p => showPacks || p.pricePerKg != null || p.totalGrams > 0)
        .sort((a, b) => b.shownRevenue - a.shownRevenue);
    const sum = (key) => typed.reduce((total, p) => total + p[key], 0);
    const totals = {
        revenue: sum('shownRevenue'), packs: sum('totalQuantity'), grams: sum('totalGrams'),
        packRevenue: sum('packRevenue'), weightRevenue: sum('weightRevenue')
    };
    const products = typed
        .filter(p => !productId || String(p.id) === String(productId))
        .map(p => ({ ...p, share: totals.revenue > 0 ? Math.round((p.shownRevenue / totals.revenue) * 100) : 0 }));
    return { products, totals };
};

/** The best sellers by revenue. Pieces and kg can't be ranked against each other by count. */
const topProductsByRevenue = (orders, limit = 5) => {
    const totals = new Map();
    for (const order of orders) {
        for (const item of readItems(order) || []) {
            const name = item.name || 'Unknown';
            if (!totals.has(name)) totals.set(name, { name, count: 0, grams: 0, revenue: 0 });
            const entry = totals.get(name);
            if (isWeighed(item)) {
                entry.grams += itemGrams(item);
                entry.revenue += weighedLineTotal(item);
            } else {
                entry.count += (item.quantity || 1);
                entry.revenue += (parseFloat(item.price) || 0) * (item.quantity || 1);
            }
        }
    }
    return [...totals.values()].sort((a, b) => b.revenue - a.revenue).slice(0, limit);
};

module.exports = { summariseProductSales, viewProductSales, topProductsByRevenue };
