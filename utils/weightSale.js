/**
 * Selling by weight at the counter (the Counter Sale page).
 *
 * A weighed line is saved on the order as
 *   { id, name, unit: 'kg', quantity: 1.34, price: 200, lineTotal: 268, stockTracked, categoryName }
 * where quantity is in kg, price is per kg and lineTotal is rounded to the nearest rupee.
 * A line without unit 'kg' is sold by the piece, which is every online order and every older order.
 *
 * Stock of loose items is held in whole grams (Products.looseStockGrams, NULL = not tracked),
 * apart from the piece stock (Products.stock) that online customers buy from.
 *
 * The web admin (wstore_admin/src/weightSale.js) keeps a copy of these rules, so change them together.
 */

const WEIGHT_UNIT = 'kg';
const MAX_GRAMS = 10000 * 1000; // 10,000 kg: far above any real entry, and safe in an INTEGER column

const isWeighed = (item) => item?.unit === WEIGHT_UNIT;

/** "1.34" or 1.34 -> 1340. Null unless it is 0 or more with at most 3 decimals. */
const kgToGrams = (raw) => {
    const text = String(raw ?? '').trim();
    if (!/^(\d+\.?\d{0,3}|\.\d{1,3})$/.test(text)) return null;
    const grams = Math.round(Number(text) * 1000);
    return grams <= MAX_GRAMS ? grams : null;
};

/** 1340 -> "1.340 kg" */
const formatGrams = (grams) => `${((Number(grams) || 0) / 1000).toFixed(3)} kg`;

const itemGrams = (item) => Math.round((Number(item?.quantity) || 0) * 1000);

/** Amount in whole rupees. Works in paise and grams, so halves round the same way everywhere. */
const weighedAmount = (grams, pricePerKg) => Math.round((grams * Math.round(Number(pricePerKg) * 100)) / 100000);

const weighedLineTotal = (item) => {
    const saved = Number(item?.lineTotal);
    return item?.lineTotal != null && Number.isFinite(saved) ? saved : weighedAmount(itemGrams(item), item?.price || 0);
};

/** "1.340 kg" for a weighed line, "2" for a line sold by the piece */
const quantityLabel = (item) => isWeighed(item) ? formatGrams(itemGrams(item)) : String(item?.quantity || 1);

/**
 * Reads a per-kg price from an admin form. Returns { value } (null = sold by the piece only) or { error }.
 */
const parsePricePerKg = (raw) => {
    const text = String(raw ?? '').trim();
    if (text === '' || text === 'null') return { value: null };
    if (!/^\d+(\.\d{1,2})?$/.test(text) || Number(text) <= 0) return { error: 'Price per kg must be an amount above 0' };
    return { value: Number(text) };
};

/** Reads a loose stock level in kg. Returns { value } in grams (null = not tracked) or { error }. */
const parseLooseStockKg = (raw) => {
    const text = String(raw ?? '').trim();
    if (text === '' || text === 'null') return { value: null };
    const grams = kgToGrams(text);
    return grams === null ? { error: 'Offline stock must be in kg, with up to 3 decimals' } : { value: grams };
};

class WeightSaleError extends Error {
    constructor(message, status = 400) {
        super(message);
        this.status = status;
    }
}

/**
 * Prices the weighed lines of a counter sale from the products themselves and checks the loose stock.
 * Lines sold by the piece pass through untouched. Throws WeightSaleError with a message for the admin.
 *
 * @param {Object[]} items     Lines sent by the order form
 * @param {Object[]} products  The products of the weighed lines (locked by the caller)
 * @param {number|null} branchId  The order's branch
 * @returns {{ items: Object[], looseUsed: Map<number, number> }} looseUsed: product id -> grams to deduct
 */
const priceWeighedItems = (items, products, branchId) => {
    const byId = new Map(products.map(p => [Number(p.id), p]));
    const looseUsed = new Map();

    const priced = items.map(item => {
        if (!isWeighed(item)) return item;

        const product = byId.get(Number(item.id));
        if (!product || (branchId != null && Number(product.branchId) !== Number(branchId))) {
            throw new WeightSaleError(`${item.name || 'A product'} is not available at this branch`);
        }
        if (product.pricePerKg == null) {
            throw new WeightSaleError(`${product.name} is not sold by weight`);
        }
        const grams = kgToGrams(item.quantity);
        if (!grams) {
            throw new WeightSaleError(`Enter the weight of ${product.name} in kg, with up to 3 decimals`);
        }
        // The admin has just told the customer this price, so don't quietly bill another one
        if (Number(item.price) !== Number(product.pricePerKg)) {
            throw new WeightSaleError(`The price of ${product.name} is now ₹${product.pricePerKg} per kg. Remove it and weigh it again.`, 409);
        }

        const stockTracked = product.looseStockGrams != null;
        if (stockTracked) looseUsed.set(Number(product.id), (looseUsed.get(Number(product.id)) || 0) + grams);

        return {
            id: product.id,
            name: product.name,
            unit: WEIGHT_UNIT,
            quantity: grams / 1000,
            price: Number(product.pricePerKg),
            lineTotal: weighedAmount(grams, product.pricePerKg),
            stockTracked,
            categoryName: item.categoryName || 'Uncategorized'
        };
    });

    for (const [id, grams] of looseUsed) {
        const product = byId.get(id);
        if (grams > product.looseStockGrams) {
            throw new WeightSaleError(`Only ${formatGrams(Math.max(0, product.looseStockGrams))} of offline stock is left for ${product.name}`, 409);
        }
    }
    return { items: priced, looseUsed };
};

/** Order amount before discount and delivery */
const itemsSubtotal = (items) => items.reduce((sum, item) =>
    sum + (isWeighed(item) ? weighedLineTotal(item) : (Number(item.price) || 0) * (Number(item.quantity) || 0)), 0);

/**
 * What a cancelled order puts back: [{ id, field, by }]. Weighed lines go back to the loose stock, and only
 * if they were taken from it.
 */
const stockReturns = (items) => {
    if (!Array.isArray(items)) return [];
    return items.filter(item => item.id).flatMap(item => {
        if (!isWeighed(item)) return [{ id: item.id, field: 'stock', by: item.quantity }];
        return item.stockTracked ? [{ id: item.id, field: 'looseStockGrams', by: itemGrams(item) }] : [];
    });
};

module.exports = {
    WEIGHT_UNIT,
    WeightSaleError,
    isWeighed,
    kgToGrams,
    formatGrams,
    itemGrams,
    weighedAmount,
    weighedLineTotal,
    quantityLabel,
    parsePricePerKg,
    parseLooseStockKg,
    priceWeighedItems,
    itemsSubtotal,
    stockReturns
};
