const { Product, Offer, Order, sequelize } = require('../models');
const { Op } = require('sequelize');
const { isWeighed, stockReturns } = require('../utils/weightSale');

/**
 * Handles all post-creation logic for an order:
 * 1. Deducts piece stock for products (weighed lines take loose stock when the order is saved)
 * 2. Increments offer usage count and decrements limit
 */
const handleOrderSuccess = async (order) => {
    try {
        // 1. Stock Deduction
        if (order.items && Array.isArray(order.items)) {
            for (const item of order.items) {
                // Skip catalog items as they don't have product IDs
                if (item.isCatalog || !item.id || isWeighed(item)) continue;
                
                try {
                    await Product.decrement('stock', { 
                        by: item.quantity, 
                        where: { id: item.id } 
                    });
                } catch (e) {
                    console.error(`[Stock Error] Failed for product ${item.id}:`, e.message);
                }
            }
        }

        // 2. Offer Usage Tracking
        if (order.appliedOfferCode) {
            try {
                // Increment usage count for all applied offers
                await Offer.increment('usageCount', { 
                    by: 1,
                    where: { 
                        code: order.appliedOfferCode, 
                        branchId: order.branchId 
                    } 
                });

                // Decrement limit only if a limit exists
                await Offer.decrement('usageLimit', { 
                    by: 1,
                    where: { 
                        code: order.appliedOfferCode, 
                        branchId: order.branchId,
                        usageLimit: { [Op.gt]: 0 }
                    } 
                });
                
                console.log(`[Offer Success] Tracked usage for ${order.appliedOfferCode} on Branch ${order.branchId}`);
            } catch (offerErr) {
                console.error('[Offer Error] Failed to track usage:', offerErr.message);
            }
        }

        return true;
    } catch (error) {
        console.error('[Order Success Helper Error]:', error.message);
        return false;
    }
};

/**
 * Puts a cancelled order's stock back: pieces to the piece stock, weighed lines to the loose stock.
 * Runs once per order, however many times or from however many places it is cancelled.
 */
const returnStock = async (order) => {
    try {
        await sequelize.transaction(async (transaction) => {
            const [claimed] = await Order.update(
                { stockReturned: true },
                { where: { id: order.id, stockReturned: false }, transaction }
            );
            if (!claimed) return;
            for (const { id, field, by } of stockReturns(order.items)) {
                await Product.increment(field, { by, where: { id }, transaction });
            }
        });
    } catch (e) {
        console.error(`[Restock Error] Order ${order.id}:`, e.message);
    }
};

module.exports = {
    handleOrderSuccess,
    returnStock
};
