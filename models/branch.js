'use strict';
const {
  Model
} = require('sequelize');
const { protectPasswords } = require('../utils/passwords');
module.exports = (sequelize, DataTypes) => {
  class Branch extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      Branch.belongsTo(models.Tenant, { foreignKey: 'tenantId' });
      Branch.hasMany(models.Category, { foreignKey: 'branchId' });
      Branch.hasMany(models.Product, { foreignKey: 'branchId' });
      Branch.hasMany(models.Order, { foreignKey: 'branchId' });
      Branch.hasMany(models.Customer, { foreignKey: 'branchId' });
      Branch.hasMany(models.Offer, { foreignKey: 'branchId' });
      Branch.hasMany(models.BranchLog, { foreignKey: 'branchId' });
    }
  }
  Branch.init({
    name: DataTypes.STRING,
    username: DataTypes.STRING,
    password: DataTypes.STRING,
    tenantId: DataTypes.INTEGER,
    openingTime: DataTypes.STRING,
    closingTime: DataTypes.STRING,
    latitude: DataTypes.DECIMAL(10, 8),
    longitude: DataTypes.DECIMAL(11, 8),
    deliveryRadius: DataTypes.FLOAT,
    address: DataTypes.TEXT,
    isOpen: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    closedUntil: DataTypes.STRING,
    closeReason: DataTypes.STRING,
    deliveryFeeConfig: DataTypes.JSONB,
    // Estimated delivery time in minutes, shown to customers; NULL shows none (see utils/deliveryTime.js)
    deliveryTimeMinutes: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: null
    }
  }, {
    sequelize,
    modelName: 'Branch',
  });
  protectPasswords(Branch);
  return Branch;
};