// WhatsApp (Meta) downloads product images from the link we send, so the link must be public HTTPS.
// Uploaded images were saved with the address the request came in on (`${req.protocol}://${req.get('host')}`),
// which behind a proxy can be plain http, an internal host or localhost. Meta then fails with 131053
// ("Downloading media from weblink failed"), and that drops the whole carousel.

// Returns a link Meta can download, or null when there is none
const publicImageUrl = (image, publicBaseUrl = process.env.PUBLIC_BASE_URL) => {
    if (!image || typeof image !== 'string') return null;
    const trimmed = image.trim();
    let url;
    try { url = new URL(trimmed); } catch { url = null; }

    // Our own uploads: serve them from the public address when it is configured
    const uploadsPath = url ? url.pathname : trimmed;
    if (publicBaseUrl && uploadsPath.startsWith('/uploads/')) {
        return `${publicBaseUrl.replace(/\/+$/, '')}${uploadsPath}`;
    }
    if (!url || !['http:', 'https:'].includes(url.protocol)) return null;
    // Local and private hosts can never be reached by Meta
    if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname)) return null;
    // The old placeholder service is gone
    if (url.hostname === 'via.placeholder.com') return null;
    return url.toString();
};

module.exports = { publicImageUrl };

// ---------------------------------------------------------------------------------------------
// Reachability: a public-looking link can still fail for Meta (hotlink protection on Google/other
// thumbnails, dead links, a proxy answering 503). Meta then fails the WHOLE carousel with 131053, so
// we fetch each image the way Meta does and only send the ones that answer with an image.
// ---------------------------------------------------------------------------------------------
const META_USER_AGENT = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // WhatsApp's image limit
const OK_TTL_MS = 30 * 60 * 1000;
const FAIL_TTL_MS = 5 * 60 * 1000;

// get(url, opts) is axios-compatible; injected so tests don't touch the network
const createImageChecker = ({ get, now = Date.now, timeoutMs = 4000 }) => {
    const cache = new Map(); // url -> { ok, reason, at }

    const probe = async (url) => {
        try {
            const res = await get(url, {
                timeout: timeoutMs,
                responseType: 'stream',
                maxRedirects: 3,
                validateStatus: () => true,
                headers: { 'User-Agent': META_USER_AGENT, Range: 'bytes=0-0', Accept: 'image/*' }
            });
            res.data?.destroy?.(); // we only need the headers
            if (res.status !== 200 && res.status !== 206) return { ok: false, reason: `HTTP ${res.status}` };
            const type = String(res.headers?.['content-type'] || '');
            if (!type.startsWith('image/')) return { ok: false, reason: `not an image (${type || 'no content-type'})` };
            const range = String(res.headers?.['content-range'] || '');
            const total = Number(range.split('/')[1] || res.headers?.['content-length']);
            if (total > MAX_IMAGE_BYTES) return { ok: false, reason: `too large (${total} bytes)` };
            return { ok: true };
        } catch (e) {
            return { ok: false, reason: e.code || e.message };
        }
    };

    // -> { ok, reason }; results are remembered so "hi" doesn't wait on every image every time
    const check = async (url) => {
        const hit = cache.get(url);
        if (hit && now() - hit.at < (hit.ok ? OK_TTL_MS : FAIL_TTL_MS)) return hit;
        const result = { ...(await probe(url)), at: now() };
        cache.set(url, result);
        return result;
    };

    return { check };
};

module.exports.createImageChecker = createImageChecker;
