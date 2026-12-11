// Meta can put many entries, changes, messages and statuses into ONE webhook call, especially under load
// (an ad that sends hundreds of people at once). The bot used to read only entry[0].changes[0].messages[0],
// so everyone else in the batch got no reply. This lists all of it.

// -> { statuses: [status], conversations: [[{ value, message }]] }
// Messages from the same customer stay together in order; different customers can be handled in parallel.
const parseWebhookBatch = (body) => {
    const statuses = [];
    const byPhone = new Map();
    for (const entry of body?.entry || []) {
        for (const change of entry?.changes || []) {
            const value = change?.value;
            if (!value) continue;
            for (const status of value.statuses || []) statuses.push(status);
            for (const message of value.messages || []) {
                if (!message?.from) continue;
                if (!byPhone.has(message.from)) byPhone.set(message.from, []);
                byPhone.get(message.from).push({ value, message });
            }
        }
    }
    return { statuses, conversations: [...byPhone.values()] };
};

// The sender's WhatsApp profile name from the batch's contacts list, matched by number
const profileNameFor = (value, from) => {
    const contacts = value?.contacts || [];
    const own = contacts.find(c => c.wa_id === from) || (contacts.length === 1 ? contacts[0] : null);
    return own?.profile?.name || '';
};

module.exports = { parseWebhookBatch, profileNameFor };
