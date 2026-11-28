const test = require('node:test');
const assert = require('node:assert/strict');
const { isHashed, hashPassword, verifyPassword, findByCredentials } = require('../utils/passwords');

test('hashes are salted, recognised, fit a varchar(255) and verify', async () => {
    const a = await hashPassword('s3cret pass');
    const b = await hashPassword('s3cret pass');
    assert.notEqual(a, b);
    assert.ok(isHashed(a) && isHashed(b));
    assert.ok(a.length < 255);
    assert.ok(!a.includes('s3cret'));
    assert.equal(await verifyPassword('s3cret pass', a), true);
    assert.equal(await verifyPassword('s3cret pass ', a), false);
});

test('passwords still stored as plain text keep working', async () => {
    assert.equal(await verifyPassword('admin123', 'admin123'), true);
    assert.equal(await verifyPassword('admin124', 'admin123'), false);
});

test('the stored hash itself is not accepted as the password', async () => {
    const hash = await hashPassword('x');
    assert.equal(await verifyPassword(hash, hash), false);
});

test('empty or non-text input never verifies', async () => {
    for (const [plain, stored] of [['', ''], ['', 'a'], ['a', null], [undefined, 'a'], [{}, 'a'], [123, '123']]) {
        assert.equal(await verifyPassword(plain, stored), false);
    }
});

const record = (password, saves) => {
    const r = {
        password,
        getDataValue: () => r.password,
        setDataValue: (_, v) => { r.password = v; },
        changed: () => {},
        save: async () => { saves.push(r.password); }
    };
    return r;
};

test('login returns the matching account among duplicates and upgrades a plain-text password', async () => {
    const saves = [];
    const first = record('other', saves);
    const second = record('right', saves);
    const Model = { findAll: async () => [first, second] };
    assert.equal(await findByCredentials(Model, {}, 'right'), second);
    assert.equal(saves.length, 1);
    assert.equal(await findByCredentials(Model, {}, 'wrong'), null);
    assert.equal(await findByCredentials(Model, {}, ''), null);
});

test('an already hashed password is not saved again, and a failed upgrade does not block login', async () => {
    const saves = [];
    const hashed = record(await hashPassword('pw'), saves);
    assert.equal(await findByCredentials({ findAll: async () => [hashed] }, {}, 'pw'), hashed);
    assert.equal(saves.length, 0);
    const broken = record('pw', saves);
    broken.save = async () => { throw new Error('db read-only'); };
    assert.equal(await findByCredentials({ findAll: async () => [broken] }, {}, 'pw'), broken);
});
