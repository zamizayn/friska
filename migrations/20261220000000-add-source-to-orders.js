'use strict';

// Where an order came from: 'online' (WhatsApp or the web catalog) or 'manual' (made in the admin).
// Existing orders are labelled from their items: the admin's order form has always saved each item
// with a categoryName, and WhatsApp and catalog orders never have one.
module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('Orders', 'source', {
      type: Sequelize.STRING,
      allowNull: false,
      defaultValue: 'online'
    });
    await queryInterface.sequelize.query(`
      UPDATE "Orders" SET source = 'manual'
      WHERE jsonb_typeof(items::jsonb) = 'array'
        AND EXISTS (SELECT 1 FROM jsonb_array_elements(items::jsonb) item WHERE item ? 'categoryName')
    `);
  },

  down: async (queryInterface) => {
    await queryInterface.removeColumn('Orders', 'source');
  }
};
