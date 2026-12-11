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
