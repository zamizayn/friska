/**
 * Estimated delivery time for products, stored as whole minutes (Products.deliveryTimeMinutes).
 * NULL means "no estimate": nothing is shown to the customer.
 *
 * The web admin (wstore_admin/src/deliveryTime.js), the web catalog
 * (wstore_catalog/src/deliveryTime.js) and the Flutter admin (wstore_mobile/lib/utils/delivery_time.dart) keep copies of these rules,
 * so change them together.
 */

const MAX_DELIVERY_MINUTES = 30 * 24 * 60; // 30 days

const UNITS = [
    { minutes: 1440, one: 'day', many: 'days' },
    { minutes: 60, one: 'hour', many: 'hours' },
    { minutes: 1, one: 'min', many: 'mins' }
];

/**
 * Reads a delivery time sent by an admin form (a string from multipart, or a number).
 * Returns { value } with minutes or null (cleared), or { error } when it can't be stored.
 */
const parseDeliveryMinutes = (raw) => {
    if (raw === undefined || raw === null) return { value: null };
    const text = String(raw).trim();
    if (text === '' || text === 'null') return { value: null };
    if (!/^\d+$/.test(text)) return { error: 'Delivery time must be a whole number of minutes' };
    const minutes = parseInt(text, 10);
    if (minutes === 0) return { value: null };
    if (minutes > MAX_DELIVERY_MINUTES) return { error: 'Delivery time can be at most 30 days' };
    return { value: minutes };
};

/** 90 -> "1 hour 30 mins", 120 -> "2 hours", 1440 -> "1 day". Empty string when there is no estimate. */
const formatDeliveryTime = (minutes) => {
    const total = Number(minutes);
    if (!Number.isInteger(total) || total <= 0) return '';
    const parts = [];
    let rest = total;
    for (const unit of UNITS) {
        const count = Math.floor(rest / unit.minutes);
        if (count > 0) {
            parts.push(`${count} ${count === 1 ? unit.one : unit.many}`);
            rest -= count * unit.minutes;
        }
    }
    // Two parts is plenty for a customer ("1 day 2 hours", not "1 day 2 hours 5 mins")
    return parts.slice(0, 2).join(' ');
};

/**
 * A cart arrives together, so it takes as long as its slowest item. Items without an estimate
 * are ignored; null when no item has one.
 */
const cartDeliveryMinutes = (items) => {
    let slowest = null;
    for (const item of items || []) {
        const m = Number(item?.deliveryTimeMinutes);
        if (Number.isInteger(m) && m > 0 && (slowest === null || m > slowest)) slowest = m;
    }
    return slowest;
};

/** "🚚 Estimated delivery: 2 hours", or '' when the cart has no estimate. */
const cartDeliveryLine = (items) => {
    const label = formatDeliveryTime(cartDeliveryMinutes(items));
    return label ? `🚚 Estimated delivery: ${label}` : '';
};

module.exports = {
    MAX_DELIVERY_MINUTES,
    parseDeliveryMinutes,
    formatDeliveryTime,
    cartDeliveryMinutes,
    cartDeliveryLine
};
