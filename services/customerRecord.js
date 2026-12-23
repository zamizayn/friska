const { Customer, sequelize } = require('../models');

// Any fixed number, used only for this lock
const SERIAL_NUMBER_LOCK = 7236001;

// Gives every customer without a serial number the next ones, in joining order. Normally that is only the
// customer just created; it also picks up any saved by older code while an update was being deployed.
const NUMBER_NEW_CUSTOMERS = `
    UPDATE "Customers" SET "serialNumber" = numbered.n
    FROM (
        SELECT id, (SELECT COALESCE(MAX("serialNumber"), 0) FROM "Customers")
            + ROW_NUMBER() OVER (ORDER BY "createdAt", id) AS n
        FROM "Customers" WHERE "serialNumber" IS NULL
    ) numbered
    WHERE "Customers".id = numbered.id
`;

/**
 * Saves a customer who messaged or ordered: updates the one with this phone number, or creates it with the
 * next serial number. Returns true when the customer is new.
 *
 * `branchId` moves the customer to that branch, for when they chose it themselves. `firstBranchId` is only
 * used when they have no branch yet, so buying once at another branch doesn't move a regular customer.
 *
 * It updates first instead of using an upsert, because Postgres uses up an id on every upsert, even when
 * the customer already exists.
 */
const saveCustomer = async ({ phone, name, branchId, firstBranchId }, { transaction } = {}) => {
    const values = { name, lastInteraction: new Date(), ...(branchId ? { branchId } : {}) };
    const updateExisting = async (t) => {
        const [count] = await Customer.update(values, { where: { phone }, transaction: t });
        if (count > 0 && firstBranchId) {
            await Customer.update({ branchId: firstBranchId }, { where: { phone, branchId: null }, transaction: t });
        }
        return count > 0;
    };

    if (await updateExisting(transaction)) return false;

    const create = async (t) => {
        // One new customer at a time, so no two get the same number and none is skipped
        await sequelize.query(`SELECT pg_advisory_xact_lock(${SERIAL_NUMBER_LOCK})`, { transaction: t });
        // The same customer may have been created while this waited (two messages sent together)
        if (await updateExisting(t)) return false;
        await Customer.create({ phone, branchId: firstBranchId, ...values }, { transaction: t });
        await sequelize.query(NUMBER_NEW_CUSTOMERS, { transaction: t });
        return true;
    };
    return transaction ? create(transaction) : sequelize.transaction(create);
};

module.exports = { saveCustomer };
