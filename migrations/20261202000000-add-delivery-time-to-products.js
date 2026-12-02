'use strict';

// Estimated delivery time per product, in minutes. NULL means the product shows no estimate,
// so existing products are unaffected until an admin sets one.
module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('Products', 'deliveryTimeMinutes', {
      type: Sequelize.INTEGER,
      allowNull: true,
      defaultValue: null
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn('Products', 'deliveryTimeMinutes');
  }
};
