// Which products can go in a WhatsApp product_list message. Meta rejects the whole message when any item is
// missing from the catalog or not approved by its review, so one unapproved product hid every featured product.

// review_status is 'approved', 'pending', 'rejected' or 'outdated'. Catalogs without review leave it out.
const isSendable = (row) => !!row
    && (row.review_status === undefined || row.review_status === 'approved')
    && (row.visibility === undefined || row.visibility === 'published');

// metaRows: what Meta returned for these retailer ids (ids Meta doesn't know are simply absent)
const sendableRetailerIds = (metaRows = []) => new Set(metaRows.filter(isSendable).map(r => String(r.retailer_id)));

// The first `max` products, in their order, whose retailer id is sendable; each retailer id once
const pickSendable = (products, sendableIds, max) => {
    const seen = new Set();
    const picked = [];
    for (const p of products) {
        const id = p.retailerId && String(p.retailerId);
        if (!id || seen.has(id) || !sendableIds.has(id)) continue;
        seen.add(id);
        picked.push(p);
        if (picked.length >= max) break;
    }
    return picked;
};

module.exports = { isSendable, sendableRetailerIds, pickSendable };
