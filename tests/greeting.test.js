const test = require('node:test');
const assert = require('node:assert/strict');
const { isGreeting } = require('../utils/greeting');

test('plain greetings open the menu', () => {
    for (const t of ['hi', 'Hi', 'HELLO', 'hey', 'menu', 'start', 'hola', 'hlo']) assert.ok(isGreeting(t), t);
});

test('greetings with emoji, punctuation or stretched letters open the menu', () => {
    for (const t of ['Hi 👋', 'hi!!', 'Hello.', '  hi  ', 'hiii', 'Hiiiii', 'hellooo', 'heyyy', '👋 hi', 'hi\n']) {
        assert.ok(isGreeting(t), JSON.stringify(t));
    }
});

test('a greeting with a couple of extra words opens the menu', () => {
    for (const t of ['hi there', 'Hello Friska', 'hi good morning', 'menu please']) assert.ok(isGreeting(t), t);
});

test('real questions are not greetings', () => {
    for (const t of ['hi can you deliver to kochi today', 'do you have mangoes', 'history', 'high', 'shop', '', null, '👋']) {
        assert.equal(isGreeting(t), false, String(t));
    }
});

test('tenant custom triggers work, including multi-word ones', () => {
    assert.ok(isGreeting('Namaste 🙏', 'namaste, good morning'));
    assert.ok(isGreeting('Good Morning!', 'namaste, good morning'));
    assert.equal(isGreeting('namaste'), false);
});

test('a button reply opens the menu only when its id is exactly a trigger', () => {
    const { isMenuTriggerId } = require('../utils/greeting');
    assert.ok(isMenuTriggerId('menu'));
    assert.ok(isMenuTriggerId('Menu'));
    for (const id of ['menu_back', 'start_checkout', 'shop', '', undefined]) assert.equal(isMenuTriggerId(id), false, String(id));
});
