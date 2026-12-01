// Helpers for choosing a saved WhatsApp address in the web catalog

const MAPS_LINK = /(?:maps\.google\.com\/\?q=|google\.com\/maps\?q=|maps\.googleapis\.com\/maps\/api\/staticmap\?center=)(-?\d+\.\d+),(-?\d+\.\d+)/i;

/** The web catalog adds "[A<id>]" to its order message to name a saved address. */
const parseAddressRef = (text) => {
    const match = String(text || '').match(/\[a(\d{1,9})\]/i);
    return match ? parseInt(match[1], 10) : null;
};

// A new address typed in the catalog is carried on two lines marked "[N]":
//   📍 Deliver to: <house / flat>, near <landmark> [N]
//   🗺️ https://maps.google.com/?q=<lat>,<lng> [N]
const NEW_MARK = /\[n\]/i;
const MAX_DETAILS = 200;

const isNewAddressLine = (line) => NEW_MARK.test(String(line || ''));

/**
 * Reads a new catalog address from the order message: { details, latitude, longitude }, or null if
 * there is none or it is incomplete. Pass the message as sent, to keep the customer's capitals.
 */
const parseNewAddress = (message) => {
    const lines = String(message || '').split('\n').filter(isNewAddressLine);
    const text = lines.map(l => l.match(/deliver to:\s*(.*?)\s*\[n\]/i)).find(Boolean);
    // The location comes only from the map line, never from anything typed on the details line
    const point = lines.filter(l => !/deliver to:/i.test(l))
        .map(l => l.match(/maps\.google\.com\/\?q=(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/i)).find(Boolean);
    if (!text || !point) return null;

    const details = text[1].replace(/\s+/g, ' ').trim().slice(0, MAX_DETAILS);
    const latitude = parseFloat(point[1]);
    const longitude = parseFloat(point[2]);
    if (!details || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
    return { details, latitude, longitude };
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

module.exports = { parseAddressRef, parseNewAddress, isNewAddressLine, addressCoords, toCatalogAddress };
