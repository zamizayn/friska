'use strict';

// Orders.whatsappUpdates: false = send the customer no WhatsApp messages about this order.
// Existing orders keep getting them.
module.exports = {
  up: (queryInterface, Sequelize) => queryInterface.addColumn('Orders', 'whatsappUpdates', {
    type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true
  }),
  down: (queryInterface) => queryInterface.removeColumn('Orders', 'whatsappUpdates')
};
