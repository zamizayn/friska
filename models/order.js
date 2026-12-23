'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Order extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      Order.belongsTo(models.Branch, {
        foreignKey: 'branchId',
        as: 'branch'
      });
      Order.belongsTo(models.Customer, {
        foreignKey: 'customerPhone',
        targetKey: 'phone',
        as: 'customer'
      });
      Order.belongsTo(models.DeliveryBoy, {
        foreignKey: 'deliveryBoyId',
        as: 'deliveryBoy'
      });
    }
  }
  Order.init({
    customerPhone: DataTypes.STRING,
    address: DataTypes.TEXT,
    items: DataTypes.JSONB,
    total: DataTypes.FLOAT,
    status: DataTypes.STRING,
    branchId: DataTypes.INTEGER,
    cancellationReason: DataTypes.STRING,
    paymentMethod: DataTypes.STRING,
    paymentStatus: DataTypes.STRING,
    discountAmount: {
      type: DataTypes.FLOAT,
      defaultValue: 0
    },
    appliedOfferCode: DataTypes.STRING,
    paymentTransactionId: DataTypes.STRING,
    collectedVia: DataTypes.STRING,
    formattedAddress: DataTypes.TEXT,
    deliveryLatitude: DataTypes.DECIMAL(10, 8),
    deliveryLongitude: DataTypes.DECIMAL(11, 8),
    deliveryBoyId: DataTypes.INTEGER,
    gstRate: {
      type: DataTypes.FLOAT,
      defaultValue: 0
    },
    gstAmount: {
      type: DataTypes.FLOAT,
      defaultValue: 0
    },
    subtotalBeforeTax: {
      type: DataTypes.FLOAT,
      defaultValue: 0
    },
    deliveryFee: {
      type: DataTypes.FLOAT,
      defaultValue: 0
    },
    deliveryDistanceKm: DataTypes.FLOAT,
    // 'online' (WhatsApp or the web catalog), 'manual' (made in the admin) or 'counter' (sold at the shop counter)
    source: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'online'
    },
    // 'delivery' or 'pickup' (collected at the store; manual and counter orders only)
    fulfilmentType: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'delivery'
    },
    // Set once a cancelled order's stock has gone back, so it can't go back twice
    stockReturned: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    // false = no WhatsApp messages to the customer about this order (chosen in a manual order or counter sale)
    whatsappUpdates: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    },
    isNewCustomer: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    }
  }, {
    sequelize,
    modelName: 'Order',
  });
  return Order;
};