'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Product extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      Product.belongsTo(models.Category, {
        foreignKey: 'categoryId',
        as: 'category'
      });
      Product.belongsTo(models.Branch, {
        foreignKey: 'branchId',
        as: 'branch'
      });
    }
  }
  Product.init({
    name: DataTypes.STRING,
    price: DataTypes.INTEGER,
    mrp: {
      type: DataTypes.FLOAT,
      allowNull: true,
      defaultValue: null
    },
    description: DataTypes.TEXT,
    image: DataTypes.TEXT,
    categoryId: DataTypes.INTEGER,
    stock: DataTypes.INTEGER,
    // Selling by weight in manual orders: null price = sold by the piece only
    pricePerKg: {
      type: DataTypes.FLOAT,
      allowNull: true,
      defaultValue: null
    },
    // Loose stock in whole grams, apart from the piece stock; null = not tracked
    looseStockGrams: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: null
    },
    // Sold only in the store, by weight, in manual orders; hidden from the web catalog and WhatsApp
    isOffline: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    branchId: DataTypes.INTEGER,
    retailerId: {
      type: DataTypes.STRING,
      allowNull: true
    },
    priority: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    }
  }, {
    sequelize,
    modelName: 'Product',
  });
  return Product;
};