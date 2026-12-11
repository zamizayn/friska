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
