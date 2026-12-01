const { parseBranchRef } = require('./branchPicker');
const { parseAddressRef, isNewAddressLine } = require('./savedAddress');

/** Reads the items from a web catalog order message: [{ name, quantity }]. */
const parseVisualCatalogItems = (messageText) => {
    if (!messageText) return [];
    const items = [];
    // Line format: [bullet] name x{quantity} - ₹{price}
    // The name is everything before the LAST "x{digits} -", so an "x" inside a name ("Mix Cut",
    // "1 Box") doesn't cut it short
    const itemRegex = /^(.*)x(\d+)\s*[-–—]/;
    for (const line of messageText.split('\n')) {
        // branch and address lines aren't items
        if (parseBranchRef(line) || parseAddressRef(line) || isNewAddressLine(line)) continue;
        const match = line.match(itemRegex);
        if (!match) continue;
        let name = match[1].trim();
        // Strip leading bullets, invisible Unicode, emoji, punctuation
        name = name.replace(/^[\s•\u200B\u200C\u200D\u2060\uFEFF🔹🔸▪️🛍️📦]+/g, '').trim();
        const quantity = parseInt(match[2], 10);
        if (name && quantity > 0) items.push({ name, quantity });
    }
    return items;
};

module.exports = { parseVisualCatalogItems };
