'use strict';

// The number staff see for a customer: 1, 2, 3... in the order customers joined. Customers.id can't be
// used for this because the WhatsApp webhook's old upsert used up an id on every message received.
// New customers get theirs in services/customerRecord.js.
module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn('Customers', 'serialNumber', { type: Sequelize.INTEGER, allowNull: true }, { transaction });
      await queryInterface.sequelize.query(`
        UPDATE "Customers" SET "serialNumber" = numbered.n
        FROM (SELECT id, ROW_NUMBER() OVER (ORDER BY "createdAt", id) AS n FROM "Customers") numbered
        WHERE "Customers".id = numbered.id
      `, { transaction });
      await queryInterface.addIndex('Customers', ['serialNumber'], {
        unique: true, name: 'customers_serial_number_unique', transaction
      });
    });
  },

  down: async (queryInterface) => {
    await queryInterface.removeColumn('Customers', 'serialNumber');
  }
};
