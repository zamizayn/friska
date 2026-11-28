// Helpers for choosing a saved WhatsApp address in the web catalog

const MAPS_LINK = /(?:maps\.google\.com\/\?q=|google\.com\/maps\?q=|maps\.googleapis\.com\/maps\/api\/staticmap\?center=)(-?\d+\.\d+),(-?\d+\.\d+)/i;

/** The web catalog adds "[A<id>]" to its order message to name a saved address. */
const parseAddressRef = (text) => {
    const match = String(text || '').match(/\[a(\d{1,9})\]/i);
    return match ? parseInt(match[1], 10) : null;
};

/** Coordinates of a saved address, from its columns or from the map link stored as its text. */
const addressCoords = (address) => {
    const lat = parseFloat(address.latitude);
    const lng = parseFloat(address.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { latitude: lat, longitude: lng };
    const match = String(address.address || '').match(MAPS_LINK);
    return match ? { latitude: parseFloat(match[1]), longitude: parseFloat(match[2]) } : null;
};

/** What the catalog shows. Addresses without a location can't be used and give null. */
const toCatalogAddress = (address) => {
    const coords = addressCoords(address);
    if (!coords) return null;
    const written = address.formattedAddress
        || (/^https?:\/\//i.test(String(address.address || '').trim()) ? null : address.address);
    return {
        id: address.id,
        // null when we only know the location (no readable address was saved)
        text: written ? String(written).replace(/\s+/g, ' ').trim() : null,
        savedOn: address.updatedAt || address.createdAt || null,
        ...coords
    };
};

module.exports = { parseAddressRef, addressCoords, toCatalogAddress };
