'use strict';

// Products.isOffline: true = sold only in the store, by weight, through manual orders. Such a product
// never shows in the web catalog or WhatsApp. Existing products stay online.
module.exports = {
  up: (queryInterface, Sequelize) => queryInterface.addColumn('Products', 'isOffline', {
    type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false
  }),
  down: (queryInterface) => queryInterface.removeColumn('Products', 'isOffline')
};
