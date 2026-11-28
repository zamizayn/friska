const crypto = require('crypto');
const jwt = require('jsonwebtoken');

// A "catalog key" lets the public web catalog show a WhatsApp customer their saved addresses.
// The bot puts it in the link it sends to that number; the catalog remembers it on the device.
// It expires 90 days after the customer's last visit (each visit returns a fresh one).
const LIFETIME = '90d';
const AUDIENCE = 'web-catalog';

/**
 * Keys have their own signing secret, so they can never be used as admin or delivery logins.
 * With no real secret configured the feature is off: a built-in default would let anyone forge keys.
 */
const signingSecret = () => {
    if (process.env.CATALOG_KEY_SECRET) return process.env.CATALOG_KEY_SECRET;
    if (!process.env.JWT_SECRET) return null;
    return crypto.createHmac('sha256', process.env.JWT_SECRET).update('catalog-access-key').digest('hex');
};

const isEnabled = () => !!(process.env.CATALOG_URL && signingSecret());

const issueCatalogKey = ({ tenantId, phone }) => {
    const secret = signingSecret();
    if (!secret || !tenantId || !phone) return null;
    return jwt.sign({ t: tenantId, p: String(phone) }, secret, { algorithm: 'HS256', expiresIn: LIFETIME, audience: AUDIENCE });
};

/** The customer's phone number if the key is genuine, current and for this store; otherwise null. */
const verifyCatalogKey = (key, tenantId) => {
    const secret = signingSecret();
    if (!secret || typeof key !== 'string' || !key) return null;
    try {
        const claims = jwt.verify(key, secret, { algorithms: ['HS256'], audience: AUDIENCE });
        return claims.t === tenantId && claims.p ? claims.p : null;
    } catch {
        return null;
    }
};

/** The personal catalog link for a customer, or null when the feature isn't configured. */
const catalogLink = (tenant, phone) => {
    if (!isEnabled() || !tenant?.username) return null;
    const key = issueCatalogKey({ tenantId: tenant.id, phone });
    if (!key) return null;
    // The key goes after '#': browsers don't send that part to servers, so it stays out of access logs
    return `${process.env.CATALOG_URL.replace(/\/+$/, '')}/${encodeURIComponent(tenant.username)}#k=${key}`;
};

module.exports = { isEnabled, issueCatalogKey, verifyCatalogKey, catalogLink };
