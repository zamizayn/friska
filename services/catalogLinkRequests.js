const crypto = require('crypto');

// "Verify with WhatsApp" for the web catalog:
//   1. a browser asks for a request and gets a short code (typed into a WhatsApp message) and a
//      private poll token (never shown or sent anywhere else);
//   2. the customer sends the code from WhatsApp, which claims it for their number;
//   3. they tap "Yes" in WhatsApp, which approves it;
//   4. the browser holding the poll token collects the result, once.
// Held in memory like the bot's chat sessions: a restart just means tapping the button again.
const LIFETIME_MS = 5 * 60 * 1000;
const MAX_PENDING = 5000;
// No 0/O or 1/I/L, so the code is easy to compare by eye
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;

const requests = new Map();   // code -> { tenantId, pollToken, expiresAt, phone, approved }

const prune = () => {
    const now = Date.now();
    for (const [code, request] of requests) if (request.expiresAt <= now) requests.delete(code);
};

const newCode = () => Array.from({ length: CODE_LENGTH }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');

const live = (code, tenantId) => {
    const request = requests.get(String(code || '').toUpperCase());
    if (!request || request.tenantId !== tenantId || request.expiresAt <= Date.now()) return null;
    return request;
};

/** Returns { code, pollToken, expiresInSeconds }, or null if too many requests are waiting. */
const create = (tenantId) => {
    prune();
    if (requests.size >= MAX_PENDING) return null;
    let code = newCode();
    while (requests.has(code)) code = newCode();
    const pollToken = crypto.randomBytes(32).toString('base64url');
    requests.set(code, { tenantId, pollToken, expiresAt: Date.now() + LIFETIME_MS, phone: null, approved: false });
    return { code, pollToken, expiresInSeconds: LIFETIME_MS / 1000 };
};

/** The code arrived from this WhatsApp number. Only one number can ever claim a code. */
const claim = (code, tenantId, phone) => {
    const request = live(code, tenantId);
    if (!request || (request.phone && request.phone !== phone)) return false;
    request.phone = phone;
    return true;
};

const approve = (code, tenantId, phone) => {
    const request = live(code, tenantId);
    if (!request || !phone || request.phone !== phone) return false;
    request.approved = true;
    return true;
};

const reject = (code, tenantId, phone) => {
    const request = live(code, tenantId);
    if (!request || request.phone !== phone) return false;
    requests.delete(String(code).toUpperCase());
    return true;
};

/** For the browser: { status: 'pending' | 'expired' } or, once only, { status: 'approved', phone }. */
const collect = (pollToken, tenantId) => {
    prune();
    if (typeof pollToken !== 'string' || !pollToken) return { status: 'expired' };
    for (const [code, request] of requests) {
        if (request.pollToken !== pollToken || request.tenantId !== tenantId) continue;
        if (!request.approved) return { status: 'pending' };
        requests.delete(code);
        return { status: 'approved', phone: request.phone };
    }
    return { status: 'expired' };
};

module.exports = { create, claim, approve, reject, collect, LIFETIME_MS };
