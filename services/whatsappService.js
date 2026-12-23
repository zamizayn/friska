const axios = require('axios');
const { sendableRetailerIds } = require('../utils/metaCatalog');

// Every send to the Graph API gives up after this long. Without a limit a stalled connection held the
// customer's reply (and every message after it in that handler) indefinitely.
const SEND_TIMEOUT_MS = 15000;
const graph = axios.create({ timeout: SEND_TIMEOUT_MS });

const getUrl = (config) => {
    const version = config.version || process.env.GRAPH_API_VERSION || 'v21.0';
    const phoneId = config.phoneNumberId || process.env.PHONE_NUMBER_ID;
    return `https://graph.facebook.com/${version}/${phoneId}/messages`;
};

const getHeaders = (config) => {
    const token = config.whatsappToken || process.env.WHATSAPP_TOKEN;
    return {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
    };
};

const sendTextMessage = async (to, message, config = {}) => {
    try {
        await graph.post(getUrl(config), {
            messaging_product: 'whatsapp',
            to,
            type: 'text',
            text: { body: message }
        }, { headers: getHeaders(config) });
    } catch (error) {
        console.error('WhatsApp Text Error:', error.response?.data || error.message);
        throw error;
    }
};

const sendButtonMessage = async (to, bodyText, buttons, config = {}) => {
    try {
        await graph.post(getUrl(config), {
            messaging_product: 'whatsapp',
            to,
            type: 'interactive',
            interactive: {
                type: 'button',
                body: { text: bodyText },
                action: {
                    buttons: buttons.map(button => ({
                        type: 'reply',
                        reply: { id: button.id, title: button.title }
                    }))
                }
            }
        }, { headers: getHeaders(config) });
    } catch (error) {
        console.error('WhatsApp Button Error:', error.response?.data || error.message);
        throw error;
    }
};

// WhatsApp rejects a whole list that has more than 10 rows, titles over 24 characters or
// descriptions over 72. Trim to those limits so an oversized list degrades instead of failing.
const fitListSections = (sections) => {
    let remaining = 10;
    return sections
        .map(s => {
            const rows = (s.rows || []).slice(0, Math.max(remaining, 0)).map(r => ({
                ...r,
                title: String(r.title || '').slice(0, 24),
                ...(r.description ? { description: String(r.description).slice(0, 72) } : {})
            }));
            if ((s.rows || []).length > rows.length) console.warn(`[WhatsApp] List had ${s.rows.length} rows, trimmed to ${rows.length}`);
            remaining -= rows.length;
            return { ...s, title: (s.title || '').slice(0, 24), rows };
        })
        .filter(s => s.rows.length > 0);
};

const sendListMessage = async (to, bodyText, buttonText, sections, config = {}) => {
    try {
        await graph.post(getUrl(config), {
            messaging_product: 'whatsapp',
            to,
            type: 'interactive',
            interactive: {
                type: 'list',
                body: { text: bodyText },
                action: {
                    button: (buttonText || 'Select').slice(0, 20),
                    sections: fitListSections(sections)
                }
            }
        }, { headers: getHeaders(config) });
    } catch (error) {
        console.error('WhatsApp List Error:', error.response?.data || error.message);
        throw error;
    }
};

// WhatsApp limits: body 1024 characters, button text 20, footer 60
const ctaUrlPayload = (to, bodyText, buttonText, url, footerText) => ({
    messaging_product: 'whatsapp',
    to,
    type: 'interactive',
    interactive: {
        type: 'cta_url',
        body: { text: String(bodyText).slice(0, 1024) },
        ...(footerText ? { footer: { text: String(footerText).slice(0, 60) } } : {}),
        action: {
            name: 'cta_url',
            parameters: { display_text: String(buttonText).slice(0, 20), url }
        }
    }
});

// A message with one button that opens a link
const sendCtaUrlMessage = async (to, bodyText, buttonText, url, config = {}, footerText = '') => {
    try {
        await graph.post(getUrl(config), ctaUrlPayload(to, bodyText, buttonText, url, footerText), { headers: getHeaders(config) });
    } catch (error) {
        // The link carries a personal key, so it is never logged
        console.error('WhatsApp Link Button Error:', error.response?.data || error.message);
        throw error;
    }
};

const sendImageMessage = async (to, imageUrl, caption = '', config = {}) => {
    try {
        await graph.post(getUrl(config), {
            messaging_product: 'whatsapp',
            to,
            type: 'image',
            image: { link: imageUrl, caption }
        }, { headers: getHeaders(config) });
    } catch (error) {
        console.error('WhatsApp Image Error:', error.response?.data || error.message);
        throw error;
    }
};

const sendVideoMessage = async (to, videoUrl, caption = '', config = {}) => {
    try {
        await graph.post(getUrl(config), {
            messaging_product: 'whatsapp',
            to,
            type: 'video',
            video: { link: videoUrl, caption }
        }, { headers: getHeaders(config) });
    } catch (error) {
        console.error('WhatsApp Video Error:', error.response?.data || error.message);
        throw error;
    }
};

const sendLocationRequest = async (to, bodyText, config = {}) => {
    try {
        await graph.post(getUrl(config), {
            messaging_product: 'whatsapp',
            to,
            type: 'interactive',
            interactive: {
                type: 'location_request_message',
                body: { text: bodyText },
                action: { name: 'send_location' }
            }
        }, { headers: getHeaders(config) });
    } catch (error) {
        console.error('WhatsApp Location Request Error:', error.response?.data || error.message);
        throw error;
    }
};

const sendProductCardMessage = async (to, product, config = {}) => {
    try {
        await graph.post(getUrl(config), {
            messaging_product: 'whatsapp',
            to,
            type: 'interactive',
            interactive: {
                type: 'button',
                header: { type: 'image', image: { link: product.image } },
                body: {
                    text: `🔥 ${product.name}\n\n💰 ₹${product.price}\n\n📝 ${product.description}`
                },
                footer: { text: 'Friska 🛍️' },
                action: {
                    buttons: [
                        { type: 'reply', reply: { id: `add_${product.id}`, title: 'Add To Cart' } },
                        { type: 'reply', reply: { id: `buy_${product.id}`, title: 'Buy Now' } }
                    ]
                }
            }
        }, { headers: getHeaders(config) });
    } catch (error) {
        console.error('WhatsApp Product Card Error:', error.response?.data || error.message);
        throw error;
    }
};

const sendSingleProductMessage = async (to, catalogId, productRetailerId, bodyText = 'Here is the product you requested', footerText = 'Friska 🛍️', config = {}) => {
    try {
        await graph.post(getUrl(config), {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to,
            type: 'interactive',
            interactive: {
                type: 'product',
                body: { text: bodyText },
                footer: { text: footerText },
                action: {
                    catalog_id: catalogId,
                    product_retailer_id: productRetailerId
                }
            }
        }, { headers: getHeaders(config) });
    } catch (error) {
        console.error('WhatsApp Single Product Error:', error.response?.data || error.message);
        throw error;
    }
};

const sendMultiProductMessage = async (to, catalogId, headerText = 'Our Products', bodyText = 'Check out our latest collection', sections, config = {}) => {
    try {
        await graph.post(getUrl(config), {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to,
            type: 'interactive',
            interactive: {
                type: 'product_list',
                header: { type: 'text', text: headerText.slice(0, 60) },
                body: { text: bodyText },
                footer: { text: 'Friska 🛍️' },
                action: {
                    catalog_id: catalogId,
                    sections: sections.map(s => ({
                        title: (s.title || '').slice(0, 24),
                        product_items: s.product_items
                    }))
                }
            }
        }, { headers: getHeaders(config) });
    } catch (error) {
        console.error('WhatsApp Multi Product Error:', JSON.stringify(error.response?.data || error.message, null, 2));
        console.error('Payload:', JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to,
            type: 'interactive',
            interactive: {
                type: 'product_list',
                header: { type: 'text', text: headerText.slice(0, 60) },
                body: { text: bodyText },
                footer: { text: 'Friska 🛍️' },
                action: {
                    catalog_id: catalogId,
                    sections: sections.map(s => ({
                        title: (s.title || '').slice(0, 24),
                        product_items: s.product_items
                    }))
                }
            }
        }, null, 2));
        throw error;
    }
};

const sendCarouselMessage = async (to, bodyText, cards, config = {}) => {
    try {
        await graph.post(getUrl(config), {
            messaging_product: 'whatsapp',
            to,
            type: 'interactive',
            interactive: {
                type: 'carousel',
                body: { text: bodyText },
                action: {
                    cards: cards.map((card, index) => ({
                        card_index: index,
                        type: 'button',
                        header: {
                            type: 'image',
                            image: { link: card.image }
                        },
                        body: {
                            text: (card.title || '').slice(0, 32)
                        },
                        action: {
                            buttons: card.buttons.map(btn => ({
                                type: 'quick_reply',
                                quick_reply: { id: btn.id, title: btn.title.slice(0, 20) }
                            }))
                        }
                    }))
                }
            }
        }, { headers: getHeaders(config) });
    } catch (error) {
        console.error('WhatsApp Carousel Error Payload:', JSON.stringify(error.response?.data || error.message, null, 2));
        throw error;
    }
};

const sendDocumentMessage = async (to, mediaId, filename, config = {}) => {
    try {
        await graph.post(getUrl(config), {
            messaging_product: 'whatsapp',
            to,
            type: 'document',
            document: {
                id: mediaId,
                filename
            }
        }, { headers: getHeaders(config) });
    } catch (error) {
        console.error('WhatsApp Document Error:', error.response?.data || error.message);
        throw error;
    }
};

const sendTypingIndicator = async (to, config = {}) => {
    try {
        await graph.post(getUrl(config), {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to,
            sender_action: 'typing_on'
        }, { headers: getHeaders(config) });
    } catch (error) {
        // WhatsApp Cloud API might not support this officially yet, so we just log and ignore
        // console.error('WhatsApp Typing Indicator Error:', error.response?.data || error.message);
    }
};

const uploadMedia = async (filePath, type, config = {}) => {
    try {
        const phoneId = config.phoneNumberId || process.env.PHONE_NUMBER_ID;
        const token = config.whatsappToken || process.env.WHATSAPP_TOKEN;
        const version = config.version || process.env.GRAPH_API_VERSION || 'v17.0';

        const FormData = require('form-data');
        const fs = require('fs');
        const form = new FormData();
        form.append('file', fs.createReadStream(filePath));
        form.append('type', type);
        form.append('messaging_product', 'whatsapp');

        const res = await axios.post(`https://graph.facebook.com/${version}/${phoneId}/media`, form, {
            headers: {
                ...form.getHeaders(),
                'Authorization': `Bearer ${token}`
            }
        });
        return res.data.id;
    } catch (error) {
        console.error('WhatsApp Media Upload Error:', error.response?.data || error.message);
        throw error;
    }
};

const getMediaUrl = async (mediaId, config = {}) => {
    try {
        const token = config.whatsappToken || process.env.WHATSAPP_TOKEN;
        const version = config.version || process.env.GRAPH_API_VERSION || 'v17.0';

        const res = await axios.get(`https://graph.facebook.com/${version}/${mediaId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        return res.data.url;
    } catch (error) {
        console.error('WhatsApp Get Media URL Error:', error.response?.data || error.message);
        throw error;
    }
};

/**
 * Syncs a product to the Meta Catalog via the Batch API
 */
const syncProductToMeta = async (product, config) => {
    const { catalogId, whatsappToken } = config;
    if (!catalogId || !whatsappToken) {
        console.log('[Meta Sync] Skipped: catalogId or whatsappToken missing');
        return;
    }

    try {
        console.log(`[Meta Sync] 🚀 Starting upload for: ${product.name}`);
        const axios = require('axios');
        const version = config.version || process.env.GRAPH_API_VERSION || 'v17.0';
        const url = `https://graph.facebook.com/${version}/${catalogId}/batch`;

        const payload = {
            allow_upsert: true,
            item_type: 'ITEM', // ✅ required here
            requests: [{
                method: 'CREATE',
                retailer_id: String(product.retailerId),
                data: {
                    name: product.name,
                    description: (product.description || product.name).slice(0, 9000),
                    image_url: product.image,
                    price: Math.round(product.price * 100),
                    currency: 'INR',
                    availability: (!product.isOffline && product.stock && product.stock > 0) ? 'in stock' : 'out of stock',
                    condition: 'new',
                    url: `https://wstore.app/p/${product.id}`
                }
            }]
        };

        const res = await axios.post(url, payload, {
            headers: {
                'Authorization': `Bearer ${whatsappToken}`,
                'Content-Type': 'application/json'
            }
        });
        console.log(`[Meta Sync] Result for ${product.name}:`, JSON.stringify(res.data, null, 2));
        return res.data;
    } catch (e) {
        console.error(`[Meta Sync] Failed for ${product.name}:`, e.response?.data || e.message);
        throw e;
    }
};

/**
 * Fetches the current status and errors for a product from Meta Catalog
 */
const getProductMetaStatus = async (retailerId, config) => {
    const { catalogId, whatsappToken } = config;
    if (!catalogId || !whatsappToken) {
        throw new Error('catalogId or whatsappToken missing');
    }

    try {
        const axios = require('axios');
        const version = config.version || process.env.GRAPH_API_VERSION || 'v21.0';
        const url = `https://graph.facebook.com/${version}/${catalogId}/products`;

        const res = await axios.get(url, {
            params: {
                filter: JSON.stringify({ retailer_id: { eq: String(retailerId) } }),
                fields: 'id,name,retailer_id,availability,visibility,errors,review_status',
                access_token: whatsappToken
            }
        });

        if (res.data.data && res.data.data.length > 0) {
            return res.data.data[0];
        }
        return null;
    } catch (e) {
        console.error(`[Meta Status] Failed for ${retailerId}:`, e.response?.data || e.message);
        throw e;
    }
};

// Meta's review status for catalog items, cached so the "Hi" menu doesn't wait on Meta for every greeting.
// key `${catalogId}:${retailerId}` -> { sendable, at }
const CATALOG_STATUS_TTL_MS = 10 * 60 * 1000;
const catalogStatusCache = new Map();

/**
 * Of these retailer ids, the ones Meta will accept in a product_list message (in the catalog, approved, published).
 * Returns null when Meta can't be asked, so the caller can decide what to do without the check.
 */
const getSendableRetailerIds = async (retailerIds, config = {}) => {
    const { catalogId, whatsappToken } = config;
    const ids = [...new Set(retailerIds.filter(Boolean).map(String))];
    if (!catalogId || !whatsappToken || ids.length === 0) return null;

    const now = Date.now();
    const sendable = new Set();
    const unknown = [];
    for (const id of ids) {
        const hit = catalogStatusCache.get(`${catalogId}:${id}`);
        if (hit && now - hit.at < CATALOG_STATUS_TTL_MS) {
            if (hit.sendable) sendable.add(id);
        } else {
            unknown.push(id);
        }
    }
    if (unknown.length === 0) return sendable;

    try {
        const version = config.version || process.env.GRAPH_API_VERSION || 'v21.0';
        const res = await graph.get(`https://graph.facebook.com/${version}/${catalogId}/products`, {
            params: {
                filter: JSON.stringify({ retailer_id: { is_any: unknown } }),
                fields: 'retailer_id,review_status,visibility,availability',
                limit: 100
            },
            headers: { Authorization: `Bearer ${whatsappToken}` },
            timeout: 5000
        });
        const rows = res.data?.data || [];
        const ok = sendableRetailerIds(rows);
        const rejected = rows.filter(r => !ok.has(String(r.retailer_id)));
        if (rejected.length) {
            console.warn('[Meta Catalog] Not sendable yet:', rejected.map(r => `${r.retailer_id} (${r.review_status || 'no review'}, ${r.visibility || '-'})`).join(', '));
        }
        const missing = unknown.filter(id => !rows.some(r => String(r.retailer_id) === id));
        if (missing.length) console.warn('[Meta Catalog] Not in the Meta catalog:', missing.join(', '));
        for (const id of unknown) {
            catalogStatusCache.set(`${catalogId}:${id}`, { sendable: ok.has(id), at: now });
            if (ok.has(id)) sendable.add(id);
        }
        return sendable;
    } catch (e) {
        console.error('[Meta Catalog] Could not check review status:', e.response?.data || e.message);
        return null;
    }
};

const sendTemplateMessage = async (to, templateName, bodyParams, config = {}, headerImage = null) => {
    try {
        const components = [];

        if (headerImage) {
            components.push({
                type: 'header',
                parameters: [{ type: 'image', image: { link: headerImage } }]
            });
        }

        components.push({
            type: 'body',
            parameters: bodyParams.map(p => ({ type: 'text', text: String(p) }))
        });

        await graph.post(getUrl(config), {
            messaging_product: 'whatsapp',
            to,
            type: 'template',
            template: {
                name: templateName,
                language: { code: 'en', policy: 'deterministic' },
                components
            }
        }, { headers: getHeaders(config) });
    } catch (error) {
        console.error('WhatsApp Template Error:', error.response?.data || error.message);
        throw error;
    }
};

module.exports = {
    sendTextMessage,
    sendButtonMessage,
    sendCtaUrlMessage,
    ctaUrlPayload,
    sendListMessage,
    sendImageMessage,
    sendVideoMessage,
    sendLocationRequest,
    sendProductCardMessage,
    sendSingleProductMessage,
    sendMultiProductMessage,
    sendCarouselMessage,
    sendDocumentMessage,
    sendTypingIndicator,
    sendTemplateMessage,
    uploadMedia,
    getMediaUrl,
    syncProductToMeta,
    getProductMetaStatus,
    getSendableRetailerIds
};