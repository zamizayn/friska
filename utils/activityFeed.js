// Pure helpers for the admin "Live Activity" feed (dashboard card + full activity page).
// Kept free of DB access so they can be unit tested without a database.

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

const toPositiveInt = (raw) => {
    if (raw === undefined || raw === null || raw === '') return null;
    const str = String(raw).trim();
    if (!/^\d+$/.test(str)) return NaN;
    const n = Number(str);
    return n > 0 ? n : NaN;
};

// page/limit from the query string. Bad values fall back to defaults instead of failing the request.
const parseActivityPaging = (query = {}) => {
    const page = toPositiveInt(query.page);
    const limit = toPositiveInt(query.limit);
    const safePage = Number.isInteger(page) ? page : 1;
    const safeLimit = Number.isInteger(limit) ? Math.min(limit, MAX_LIMIT) : DEFAULT_LIMIT;
    return { page: safePage, limit: safeLimit, offset: (safePage - 1) * safeLimit };
};

// '' / missing / 'all' mean "every branch the caller can see".
const parseBranchFilter = (raw) => {
    if (raw === undefined || raw === null) return { value: null };
    const str = String(raw).trim();
    if (str === '' || str.toLowerCase() === 'all') return { value: null };
    const n = toPositiveInt(str);
    if (!Number.isInteger(n)) return { error: 'branchId must be a positive whole number' };
    return { value: n };
};

// Product/category ids referenced by a page of logs, so names can be looked up in one query each.
const collectLookupIds = (logs = []) => {
    const productIds = new Set();
    const categoryIds = new Set();
    for (const log of logs) {
        const details = log?.details || {};
        if (log?.actionType === 'PRODUCT_VIEWED' || log?.actionType === 'ADDED_TO_CART') {
            const id = toPositiveInt(details.productId);
            if (Number.isInteger(id)) productIds.add(id);
        } else if (log?.actionType === 'CATEGORY_VIEWED') {
            const id = toPositiveInt(details.categoryId);
            if (Number.isInteger(id)) categoryIds.add(id);
        }
    }
    return { productIds: [...productIds], categoryIds: [...categoryIds] };
};

// Returns new log objects with current product/category names (the name stored at log time may be stale).
const enrichActivityLogs = (logs = [], productNames = new Map(), categoryNames = new Map()) =>
    logs.map((log) => {
        const details = { ...(log.details || {}) };
        const productName = productNames.get(toPositiveInt(details.productId));
        const categoryName = categoryNames.get(toPositiveInt(details.categoryId));
        if (productName && (log.actionType === 'PRODUCT_VIEWED' || log.actionType === 'ADDED_TO_CART')) {
            details.productName = productName;
        }
        if (categoryName && log.actionType === 'CATEGORY_VIEWED') details.categoryName = categoryName;
        return { ...log, details };
    });

module.exports = {
    DEFAULT_LIMIT,
    MAX_LIMIT,
    parseActivityPaging,
    parseBranchFilter,
    collectLookupIds,
    enrichActivityLogs,
};
