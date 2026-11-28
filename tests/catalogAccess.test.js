const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const access = require('../services/catalogAccess');

const configure = (env = { JWT_SECRET: 'server-secret', CATALOG_URL: 'https://shop.example.com/' }) => {
    for (const k of ['JWT_SECRET', 'CATALOG_URL', 'CATALOG_KEY_SECRET']) delete process.env[k];
    Object.assign(process.env, env);
};
const PHONE = '919605332919';

test('a key round-trips to the phone number, only for its own store', () => {
    configure();
    const key = access.issueCatalogKey({ tenantId: 1, phone: PHONE });
    assert.equal(access.verifyCatalogKey(key, 1), PHONE);
    assert.equal(access.verifyCatalogKey(key, 2), null);
});

test('keys last 90 days and no longer', () => {
    configure();
    const key = access.issueCatalogKey({ tenantId: 1, phone: PHONE });
    const { iat, exp } = jwt.decode(key);
    assert.equal(exp - iat, 90 * 24 * 3600);
    const realNow = Date.now;
    try {
        Date.now = () => realNow() + 89 * 864e5;
        assert.equal(access.verifyCatalogKey(key, 1), PHONE);
        const renewed = access.issueCatalogKey({ tenantId: 1, phone: PHONE });   // a visit on day 89
        Date.now = () => realNow() + 91 * 864e5;
        assert.equal(access.verifyCatalogKey(key, 1), null);
        assert.equal(access.verifyCatalogKey(renewed, 1), PHONE);                // sliding: still valid
        Date.now = () => realNow() + 180 * 864e5;
        assert.equal(access.verifyCatalogKey(renewed, 1), null);
    } finally {
        Date.now = realNow;
    }
});

test('edited, foreign-signed, unsigned and empty keys are rejected', () => {
    configure();
    const key = access.issueCatalogKey({ tenantId: 1, phone: PHONE });
    const [head, body, sig] = key.split('.');
    const forgedBody = Buffer.from(JSON.stringify({ ...jwt.decode(key), p: '911111111111' })).toString('base64url');
    assert.equal(access.verifyCatalogKey(`${head}.${forgedBody}.${sig}`, 1), null);
    assert.equal(access.verifyCatalogKey(jwt.sign({ t: 1, p: PHONE }, 'other', { audience: 'web-catalog' }), 1), null);
    assert.equal(access.verifyCatalogKey(jwt.sign({ t: 1, p: PHONE }, null, { algorithm: 'none', audience: 'web-catalog' }), 1), null);
    for (const v of ['', null, undefined, 'abc', 42]) assert.equal(access.verifyCatalogKey(v, 1), null);
});

test('catalog keys and admin logins cannot stand in for each other', () => {
    configure();
    const key = access.issueCatalogKey({ tenantId: 1, phone: PHONE });
    assert.throws(() => jwt.verify(key, process.env.JWT_SECRET));                 // admin middleware rejects it
    const adminToken = jwt.sign({ role: 'superadmin', t: 1, p: PHONE }, process.env.JWT_SECRET, { audience: 'web-catalog' });
    assert.equal(access.verifyCatalogKey(adminToken, 1), null);
});

test('off unless a real secret and the catalog address are configured', () => {
    configure({ CATALOG_URL: 'https://shop.example.com' });                       // no secret
    assert.equal(access.isEnabled(), false);
    assert.equal(access.issueCatalogKey({ tenantId: 1, phone: PHONE }), null);
    assert.equal(access.catalogLink({ id: 1, username: 'friska' }, PHONE), null);
    configure({ JWT_SECRET: 's' });                                               // no address
    assert.equal(access.isEnabled(), false);
    configure({ CATALOG_URL: 'https://shop.example.com', CATALOG_KEY_SECRET: 'k' });
    assert.equal(access.isEnabled(), true);
});

test('the link keeps the key after # and contains no phone number', () => {
    configure();
    const link = access.catalogLink({ id: 1, username: 'friska' }, PHONE);
    assert.match(link, /^https:\/\/shop\.example\.com\/friska#k=[\w-]+\.[\w-]+\.[\w-]+$/);
    assert.ok(!link.includes(PHONE));
});
