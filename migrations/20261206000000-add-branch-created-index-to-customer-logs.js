'use strict';

// The activity page lists CustomerLogs newest-first, filtered by branch. This table grows with
// every customer interaction, so give that query an index instead of a full scan + sort.
module.exports = {
  up: async (queryInterface) => {
    await queryInterface.addIndex('CustomerLogs', ['branchId', 'createdAt'], {
      name: 'customer_logs_branch_created_idx'
    });
  },

  down: async (queryInterface) => {
    await queryInterface.removeIndex('CustomerLogs', 'customer_logs_branch_created_idx');
  }
};
