const crypto = require('crypto');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);
const KEY_LENGTH = 64;
// scrypt$<16-byte salt, base64>$<64-byte key, base64>
const HASH_FORMAT = /^scrypt\$[A-Za-z0-9+/]{22}==\$[A-Za-z0-9+/]{86}==$/;

const isHashed = (value) => typeof value === 'string' && HASH_FORMAT.test(value);

const hashPassword = async (plain) => {
    const salt = crypto.randomBytes(16);
    const key = await scrypt(String(plain), salt, KEY_LENGTH);
    return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
};

const sha = (value) => crypto.createHash('sha256').update(String(value)).digest();

/**
 * Checks a typed password against what is stored. Stored values may still be plain text (accounts
 * that haven't logged in since hashing was introduced); those are upgraded on their next login.
 */
const verifyPassword = async (plain, stored) => {
    if (typeof plain !== 'string' || !plain || !stored) return false;
    if (isHashed(stored)) {
        const [, salt, key] = stored.split('$');
        const expected = Buffer.from(key, 'base64');
        const actual = await scrypt(plain, Buffer.from(salt, 'base64'), expected.length);
        return crypto.timingSafeEqual(actual, expected);
    }
    return crypto.timingSafeEqual(sha(plain), sha(stored));
};

/**
 * Model setup: hashes the password whenever it is saved, ignores a blank password on update
 * (edit forms send one to mean "unchanged"), and never includes it in API responses.
 */
const protectPasswords = (Model) => {
    Model.addHook('beforeSave', 'hashPassword', async (instance) => {
        if (!instance.changed('password')) return;
        const next = instance.getDataValue('password');
        if (next === '' || next == null) {
            if (!instance.isNewRecord) {
                instance.setDataValue('password', instance.previous('password'));
                instance.changed('password', false);
            }
            return;
        }
        if (!isHashed(next)) instance.setDataValue('password', await hashPassword(next));
    });
    Model.prototype.toJSON = function toJSON() {
        // Not { plain: true }: nested records must stay model instances so their own toJSON
        // runs and strips their passwords too (e.g. the business inside a branch list)
        const values = { ...this.get({ clone: true }) };
        delete values.password;
        return values;
    };
};

/**
 * Returns the first record matching `query` whose password is right, or null. A plain-text
 * password that matches is re-saved as a hash.
 */
const findByCredentials = async (Model, query, password) => {
    if (typeof password !== 'string' || !password) return null;
    const candidates = await Model.findAll(query);
    for (const record of candidates) {
        const stored = record.getDataValue('password');
        if (!await verifyPassword(password, stored)) continue;
        if (!isHashed(stored)) {
            try {
                record.setDataValue('password', password);
                record.changed('password', true);
                await record.save({ fields: ['password'] });
            } catch (e) {
                // Logging in must not fail just because the upgrade did
                console.error('[Auth] Could not upgrade a stored password:', e.message);
            }
        }
        return record;
    }
    return null;
};

module.exports = { isHashed, hashPassword, verifyPassword, protectPasswords, findByCredentials };
