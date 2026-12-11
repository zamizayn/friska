// Recognises the messages that should open the home menu ("Hi", "Hello 👋", "hiii", "hi there", "Menu please").
// Anything that is not a greeting falls through to the other handlers and, last, the AI fallback, which is slow
// (a Gemini call) and does not show the menu, so a greeting that is missed here feels like a slow or missing reply.

const DEFAULT_TRIGGERS = ['hi', 'hello', 'start', 'menu', 'hey', 'hii', 'hai', 'helo', 'hola', 'yo', 'hlo', 'hy'];

// A greeting may carry a couple of extra words ("hi there", "hello good morning"); longer messages are real questions
const MAX_GREETING_WORDS = 3;

// Lowercase, drop emoji and punctuation, squeeze spaces
const normalize = (text) => String(text ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// "hiii" -> "hi", "hellooo" -> "helo", "heyyy" -> "hey": both sides are squeezed, so "hello" still matches "hello"
const squeeze = (word) => word.replace(/(\p{L})\1+/gu, '$1');

// customTriggers: the tenant's comma-separated whatsappSettings.menuTriggers
const parseTriggers = (customTriggers = '') => {
    const custom = String(customTriggers || '').split(',').map(normalize).filter(Boolean);
    return [...new Set([...DEFAULT_TRIGGERS, ...custom])];
};

const isGreeting = (text, customTriggers = '') => {
    const normalized = normalize(text);
    if (!normalized) return false;
    const triggers = parseTriggers(customTriggers);
    const squeezedTriggers = new Set(triggers.map(t => t.split(' ').map(squeeze).join(' ')));
    const words = normalized.split(' ').map(squeeze);

    // The whole message is a trigger (also covers multi-word custom triggers like "good morning")
    if (squeezedTriggers.has(words.join(' '))) return true;

    // Or a short message that starts with a one-word trigger: "hi there", "menu please"
    return words.length <= MAX_GREETING_WORDS && squeezedTriggers.has(words[0]);
};

// Button and list replies carry an id, not typed text: only an id that is exactly a trigger ("menu") opens the menu
const isMenuTriggerId = (id, customTriggers = '') => !!id && parseTriggers(customTriggers).includes(String(id).toLowerCase());

module.exports = { isGreeting, isMenuTriggerId, normalize, DEFAULT_TRIGGERS, MAX_GREETING_WORDS };
