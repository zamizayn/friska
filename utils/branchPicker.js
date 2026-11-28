const { calculateDistance } = require('./distance');

// WhatsApp lists hold at most 10 rows; with more branches we page, keeping one row for "More"
const MAX_ROWS = 10;
const PAGE_SIZE = MAX_ROWS - 1;

const distanceTo = (branch, lat, lng) => {
    if (branch.latitude == null || branch.longitude == null || lat == null || lng == null) return null;
    return calculateDistance(parseFloat(branch.latitude), parseFloat(branch.longitude), parseFloat(lat), parseFloat(lng));
};

/**
 * Picks the branch for a delivery location: the nearest branch whose delivery radius covers it
 * (a branch with no radius covers everywhere). If none covers it, the nearest one is returned with
 * covered=false so the caller can say it's out of range. Branches without coordinates are ignored.
 * Returns null when no branch can be measured.
 */
const pickBranchForLocation = (branches, lat, lng) => {
    const measured = branches
        .map(branch => ({ branch, distanceKm: distanceTo(branch, lat, lng) }))
        .filter(m => m.distanceKm != null && Number.isFinite(m.distanceKm));
    if (measured.length === 0) return null;

    const covering = measured.filter(m => m.branch.deliveryRadius == null || m.distanceKm <= parseFloat(m.branch.deliveryRadius));
    const pool = covering.length ? covering : measured;
    pool.sort((a, b) => a.distanceKm - b.distanceKm);
    return { ...pool[0], covered: covering.length > 0 };
};

/** Rows for the "choose a branch" WhatsApp list, paged when there are more than 10 branches. */
const buildBranchRows = (branches, page = 1) => {
    const row = (b) => ({
        id: `branch_${b.id}`,
        title: String(b.name || `Branch ${b.id}`).slice(0, 24),
        description: String(b.address || 'Select branch').slice(0, 72)
    });
    if (branches.length <= MAX_ROWS) return branches.map(row);

    const totalPages = Math.ceil(branches.length / PAGE_SIZE);
    const current = Math.min(Math.max(parseInt(page, 10) || 1, 1), totalPages);
    const rows = branches.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map(row);
    rows.push({
        id: `branches_page_${current < totalPages ? current + 1 : 1}`,
        title: current < totalPages ? '➡️ More branches' : '↩️ First branches',
        description: `Page ${current} of ${totalPages}`
    });
    return rows;
};

/** The web catalog adds "[B<id>]" to its order message so the order goes to the branch the customer chose. */
const parseBranchRef = (text) => {
    const match = String(text || '').match(/\[b(\d{1,9})\]/i);
    return match ? parseInt(match[1], 10) : null;
};

module.exports = { pickBranchForLocation, buildBranchRows, parseBranchRef };
