// Counter Sale: weighed and packed items sold to a customer standing at the shop.
import { itemGrams, isWeighed, kgToGrams, weighedAmount } from './weightSale.js';

/** The weight that ₹amount buys, to the nearest gram */
export const gramsForAmount = (amount, pricePerKg) => Math.round((Number(amount) * 100000) / Math.round(Number(pricePerKg) * 100));

/** "300" -> 300. Null unless it is rupees above 0 with at most 2 decimals. */
export const parseAmount = (raw) => {
    const text = String(raw ?? '').trim();
    return /^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(text) && Number(text) > 0 ? Number(text) : null;
};

/**
 * What was typed in the weight or amount box, as { grams, amount }. Null while it isn't a usable number.
 * `amount` is what will be billed: whole rupees worked out from the weight, the same way as on the server.
 */
export const weighEntry = (field, text, pricePerKg) => {
    const typed = field === 'amount' ? parseAmount(text) : null;
    const grams = field === 'amount' ? (typed && gramsForAmount(typed, pricePerKg)) : kgToGrams(text);
    return grams ? { grams, amount: weighedAmount(grams, pricePerKg) } : null;
};

/** Offline = can be sold by weight, Online = can be sold by the piece, Both = everything */
export const SHOW_FILTERS = [
    ['both', 'Both', () => true],
    ['offline', 'Offline', p => p.pricePerKg != null],
    ['online', 'Online', p => !p.isOffline]
];

/** Grams of a product already on the bill, leaving out the line being edited */
export const gramsOnBill = (items, productId, exceptKey) => items.reduce((sum, i) =>
    sum + (i.id === productId && i.key !== exceptKey && isWeighed(i) ? itemGrams(i) : 0), 0);

/** A 10-digit Indian number gets its country code, which WhatsApp needs. Null if it can't be a phone number. */
export const cleanPhone = (raw) => {
    const digits = String(raw ?? '').replace(/\D/g, '').replace(/^0+/, '');
    if (digits.length === 10) return `91${digits}`;
    return digits.length > 10 && digits.length <= 15 ? digits : null;
};
