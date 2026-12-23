// Selling by weight in manual orders. Same rules as utils/weightSale.js on the server, which prices the
// order again when it is saved. A line with unit 'kg' is weighed: quantity in kg, price per kg.

const MAX_GRAMS = 10000 * 1000;

export const isWeighed = (item) => item?.unit === 'kg';

/** "1.34" -> 1340. Null unless it is 0 or more with at most 3 decimals. */
export const kgToGrams = (raw) => {
    const text = String(raw ?? '').trim();
    if (!/^(\d+\.?\d{0,3}|\.\d{1,3})$/.test(text)) return null;
    const grams = Math.round(Number(text) * 1000);
    return grams <= MAX_GRAMS ? grams : null;
};

/** 1340 -> "1.340 kg" */
export const formatGrams = (grams) => `${((Number(grams) || 0) / 1000).toFixed(3)} kg`;

/** Stored grams -> the kg text for a form field ('' when loose stock isn't tracked) */
export const gramsToKgInput = (grams) => grams == null ? '' : String(grams / 1000);

export const itemGrams = (item) => Math.round((Number(item?.quantity) || 0) * 1000);

/** Amount in whole rupees */
export const weighedAmount = (grams, pricePerKg) => Math.round((grams * Math.round(Number(pricePerKg) * 100)) / 100000);

/** What an order line costs, weighed or by the piece */
export const lineAmount = (item) => {
    if (!isWeighed(item)) return (Number(item.price) || 0) * (Number(item.quantity) || 0);
    return item.lineTotal ?? weighedAmount(itemGrams(item), item.price);
};

/** "1.340 kg" or "2" */
export const quantityLabel = (item) => isWeighed(item) ? formatGrams(itemGrams(item)) : String(item?.quantity ?? 1);

/** "5 packs, 2.210 kg": what was sold, leaving out the part that is zero */
export const soldLabel = (packs, grams) => [
    packs > 0 && `${packs} ${packs === 1 ? 'pack' : 'packs'}`,
    grams > 0 && formatGrams(grams)
].filter(Boolean).join(', ') || '0';
