'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class CustomerNote extends Model {
    static associate() {}
  }
  CustomerNote.init({
    customerPhone: { type: DataTypes.STRING, allowNull: false },
    tenantId: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    note: { type: DataTypes.TEXT, allowNull: false },
    updatedBy: DataTypes.STRING
  }, {
    sequelize,
    modelName: 'CustomerNote',
  });
  return CustomerNote;
};
