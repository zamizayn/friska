// Estimated delivery time, set per branch on the Dashboard. The API stores whole minutes
// (Branches.deliveryTimeMinutes); the form edits an amount and a unit. Same rules as utils/deliveryTime.js on the server.

export const MAX_DELIVERY_MINUTES = 30 * 24 * 60; // 30 days

export const DELIVERY_UNITS = [
    { value: 'minutes', label: 'Minutes', minutes: 1 },
    { value: 'hours', label: 'Hours', minutes: 60 },
    { value: 'days', label: 'Days', minutes: 1440 }
];

const unitMinutes = (unit) => DELIVERY_UNITS.find(u => u.value === unit)?.minutes || 60;

/** Stored minutes -> { amount, unit } for the form, in the largest unit that divides evenly. */
export const toDeliveryForm = (minutes) => {
    const m = Number(minutes);
    if (!Number.isInteger(m) || m <= 0) return { amount: '', unit: 'hours' };
    if (m % 1440 === 0) return { amount: String(m / 1440), unit: 'days' };
    if (m % 60 === 0) return { amount: String(m / 60), unit: 'hours' };
    return { amount: String(m), unit: 'minutes' };
};

/**
 * Form values -> { minutes } ('' when left blank, which clears the estimate) or { error }.
 */
export const fromDeliveryForm = (amount, unit) => {
    const text = String(amount ?? '').trim();
    if (text === '') return { minutes: '' };
    if (!/^\d+$/.test(text) || Number(text) === 0) return { error: 'Delivery time must be a whole number above 0' };
    const minutes = Number(text) * unitMinutes(unit);
    if (minutes > MAX_DELIVERY_MINUTES) return { error: 'Delivery time can be at most 30 days' };
    return { minutes: String(minutes) };
};

/** 90 -> "1 hour 30 mins"; '' when there is no estimate. */
export const formatDeliveryTime = (minutes) => {
    let rest = Number(minutes);
    if (!Number.isInteger(rest) || rest <= 0) return '';
    const parts = [];
    for (const [size, one, many] of [[1440, 'day', 'days'], [60, 'hour', 'hours'], [1, 'min', 'mins']]) {
        const count = Math.floor(rest / size);
        if (count > 0) {
            parts.push(`${count} ${count === 1 ? one : many}`);
            rest -= count * size;
        }
    }
    return parts.slice(0, 2).join(' ');
};
