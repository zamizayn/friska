'use strict';

// Selling by weight and store pickup in manual orders.
// Products.pricePerKg      NULL = sold by the piece only
// Products.looseStockGrams NULL = loose stock is not tracked; separate from the piece stock
// Orders.fulfilmentType    'delivery' or 'pickup'
// Orders.stockReturned     set once a cancelled order's stock has gone back, so it can't go back twice.
//                          Orders that are already cancelled had theirs returned at the time.
module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn('Products', 'pricePerKg', {
        type: Sequelize.FLOAT, allowNull: true, defaultValue: null
      }, { transaction });
      await queryInterface.addColumn('Products', 'looseStockGrams', {
        type: Sequelize.INTEGER, allowNull: true, defaultValue: null
      }, { transaction });
      await queryInterface.addColumn('Orders', 'fulfilmentType', {
        type: Sequelize.STRING, allowNull: false, defaultValue: 'delivery'
      }, { transaction });
      await queryInterface.addColumn('Orders', 'stockReturned', {
        type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false
      }, { transaction });
      await queryInterface.sequelize.query(
        `UPDATE "Orders" SET "stockReturned" = true WHERE status = 'cancelled'`, { transaction }
      );
    });
  },

  down: async (queryInterface) => {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeColumn('Orders', 'stockReturned', { transaction });
      await queryInterface.removeColumn('Orders', 'fulfilmentType', { transaction });
      await queryInterface.removeColumn('Products', 'looseStockGrams', { transaction });
      await queryInterface.removeColumn('Products', 'pricePerKg', { transaction });
    });
  }
};
