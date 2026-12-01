'use strict';

// Staff notes about a customer, one per business: customer records are shared by phone number across
// businesses, so the note can't live on the Customers row.
module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('CustomerNotes', {
      id: { allowNull: false, autoIncrement: true, primaryKey: true, type: Sequelize.INTEGER },
      customerPhone: { allowNull: false, type: Sequelize.STRING },
      // 0 for branches that have not been assigned to a business
      tenantId: { allowNull: false, type: Sequelize.INTEGER, defaultValue: 0 },
      note: { allowNull: false, type: Sequelize.TEXT },
      updatedBy: { type: Sequelize.STRING },
      createdAt: { allowNull: false, type: Sequelize.DATE },
      updatedAt: { allowNull: false, type: Sequelize.DATE }
    });
    await queryInterface.addIndex('CustomerNotes', ['tenantId', 'customerPhone'], { unique: true, name: 'customer_notes_tenant_phone' });
  },

  down: async (queryInterface) => {
    await queryInterface.dropTable('CustomerNotes');
  }
};
