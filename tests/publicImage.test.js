const test = require('node:test');
const assert = require('node:assert/strict');
const { publicImageUrl } = require('../utils/publicImage');

const BASE = 'https://friska-api.example.com';

test('our uploads are served from the public address, whatever host they were saved with', () => {
    for (const saved of ['http://localhost:3000/uploads/products/a.jpg', 'http://friska-api.example.com/uploads/products/a.jpg', '/uploads/products/a.jpg']) {
        assert.equal(publicImageUrl(saved, BASE), `${BASE}/uploads/products/a.jpg`, saved);
    }
    assert.equal(publicImageUrl('/uploads/products/a.jpg', `${BASE}/`), `${BASE}/uploads/products/a.jpg`);
});

test('outside images are kept', () => {
    assert.equal(publicImageUrl('https://res.cloudinary.com/x/image/upload/a.jpg', BASE), 'https://res.cloudinary.com/x/image/upload/a.jpg');
});

test('links Meta can never download are dropped', () => {
    for (const bad of [null, '', 'not a url', 'http://localhost:3000/img.jpg', 'http://192.168.1.5/a.jpg',
        'https://via.placeholder.com/600x400', '/uploads/products/a.jpg']) {
        assert.equal(publicImageUrl(bad, undefined), null, String(bad));
    }
});

const { createImageChecker } = require('../utils/publicImage');

const fakeGet = (responses) => async (url) => {
    fakeGet.calls.push(url);
    const r = responses[url];
    if (r instanceof Error) throw r;
    return { status: 200, headers: { 'content-type': 'image/jpeg' }, data: { destroy() {} }, ...r };
};

test('an image that answers like an image is reachable; failures say why', async () => {
    fakeGet.calls = [];
    const checker = createImageChecker({ get: fakeGet({
        'https://a/ok.jpg': {},
        'https://a/503.jpg': { status: 503 },
        'https://a/page': { headers: { 'content-type': 'text/html' } },
        'https://a/big.jpg': { status: 206, headers: { 'content-type': 'image/png', 'content-range': 'bytes 0-0/9999999' } },
        'https://a/down.jpg': Object.assign(new Error('connect failed'), { code: 'ECONNREFUSED' }),
    }) });
    assert.equal((await checker.check('https://a/ok.jpg')).ok, true);
    assert.deepEqual(await checker.check('https://a/503.jpg').then(r => [r.ok, r.reason]), [false, 'HTTP 503']);
    assert.match((await checker.check('https://a/page')).reason, /not an image/);
    assert.match((await checker.check('https://a/big.jpg')).reason, /too large/);
    assert.equal((await checker.check('https://a/down.jpg')).reason, 'ECONNREFUSED');
});

test('results are cached, failures for a shorter time than successes', async () => {
    fakeGet.calls = [];
    let t = 0;
    const checker = createImageChecker({ get: fakeGet({ 'https://a/ok.jpg': {}, 'https://a/bad.jpg': { status: 503 } }), now: () => t });
    await checker.check('https://a/ok.jpg'); await checker.check('https://a/ok.jpg');
    await checker.check('https://a/bad.jpg'); await checker.check('https://a/bad.jpg');
    assert.equal(fakeGet.calls.length, 2);
    t = 6 * 60 * 1000; // past the failure TTL, inside the success TTL
    await checker.check('https://a/ok.jpg'); await checker.check('https://a/bad.jpg');
    assert.equal(fakeGet.calls.length, 3);
});
