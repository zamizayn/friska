/**
 * Applies the Online / Offline choice to product data from an admin form, in place.
 *
 * An offline product is sold only by weight in manual orders, so it needs a price per kg and has no
 * price, MRP or pack stock of its own. Whatever an existing product had is kept in the database, so
 * switching it back to online brings those values back.
 *
 * Call it after pricePerKg has been read (a number, or null when blank).
 *
 * @param {Object} data          Form fields; isOffline may be a boolean or 'true' / 'false'
 * @param {Object|null} existing The saved product, or null when adding one
 * @returns {string|null} An error message, or null
 */
const applySaleChannel = (data, existing = null) => {
    if (data.isOffline !== undefined) data.isOffline = data.isOffline === true || data.isOffline === 'true';
    const offline = data.isOffline ?? existing?.isOffline ?? false;

    if (offline) {
        delete data.price;
        delete data.mrp;
        delete data.stock;
        if (!existing) Object.assign(data, { price: 0, stock: 0 });
        const pricePerKg = data.pricePerKg !== undefined ? data.pricePerKg : existing?.pricePerKg;
        return pricePerKg == null ? 'Enter the price per kg of an offline product' : null;
    }

    const price = data.price !== undefined ? data.price : existing?.price;
    if (existing?.isOffline && !(Number(price) > 0)) return 'Enter the price of an online product';
    return null;
};

module.exports = { applySaleChannel };
