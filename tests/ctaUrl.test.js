const test = require('node:test');
const assert = require('node:assert/strict');
const { ctaUrlPayload } = require('../services/whatsappService');

test('a link button message has the shape WhatsApp expects', () => {
    const p = ctaUrlPayload('9190', 'Welcome!', 'Shop', 'https://shop.example.com/friska#k=abc', 'Do not share');
    assert.equal(p.to, '9190');
    assert.equal(p.interactive.type, 'cta_url');
    assert.deepEqual(p.interactive.action, {
        name: 'cta_url',
        parameters: { display_text: 'Shop', url: 'https://shop.example.com/friska#k=abc' }
    });
    assert.equal(p.interactive.body.text, 'Welcome!');
    assert.equal(p.interactive.footer.text, 'Do not share');
});

test('text is cut to WhatsApp limits and an empty footer is left out', () => {
    const p = ctaUrlPayload('9190', 'x'.repeat(2000), 'y'.repeat(50), 'https://a.b', '');
    assert.equal(p.interactive.body.text.length, 1024);
    assert.equal(p.interactive.action.parameters.display_text.length, 20);
    assert.equal('footer' in p.interactive, false);
    assert.equal(ctaUrlPayload('1', 'b', 'c', 'https://a.b', 'z'.repeat(100)).interactive.footer.text.length, 60);
});
