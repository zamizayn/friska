const { isWeighed } = require('./weightSale');

/** The product an order line is for. The mobile admin app sends it as `productId` instead of `id`. */
const lineProductId = (item) => Number(item?.id ?? item?.productId);

/**
 * Fills in the product id, name and category that a line sold by the piece was sent without. Stock and
 * Product Sales go by the id, and invoices and the orders list show the name.
 */
const completePieceItems = (items, products) => {
    const byId = new Map(products.map(p => [Number(p.id), p]));
    return items.map(item => {
        const product = isWeighed(item) ? null : byId.get(lineProductId(item));
        if (!product) return item;
        const { productId: _productId, ...line } = item;
        return {
            ...line,
            id: product.id,
            name: item.name || product.name,
            categoryName: item.categoryName || product.category?.name || 'Uncategorized'
        };
    });
};

module.exports = { lineProductId, completePieceItems };
