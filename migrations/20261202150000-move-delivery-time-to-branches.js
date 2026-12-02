'use strict';

// Delivery time is set per branch instead of per product. Products.deliveryTimeMinutes
// (added by 20261202000000) is dropped; product values are not carried over, admins set
// each branch's time on the Dashboard. NULL shows no estimate.
module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('Branches', 'deliveryTimeMinutes', {
      type: Sequelize.INTEGER,
      allowNull: true,
      defaultValue: null
    });
    await queryInterface.removeColumn('Products', 'deliveryTimeMinutes');
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('Products', 'deliveryTimeMinutes', {
      type: Sequelize.INTEGER,
      allowNull: true,
      defaultValue: null
    });
    await queryInterface.removeColumn('Branches', 'deliveryTimeMinutes');
  }
};
