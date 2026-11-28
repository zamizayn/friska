// Branch selection helpers for the web catalog

export const distanceKm = (lat1, lon1, lat2, lon2) => {
  const rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// Nearest branch whose delivery radius covers the point (no radius = delivers anywhere), or null
export const pickBranch = (branches, lat, lng) => {
  const covering = branches
    .filter(b => b.latitude != null && b.longitude != null)
    .map(b => ({ branch: b, km: distanceKm(Number(b.latitude), Number(b.longitude), lat, lng) }))
    .filter(m => m.branch.deliveryRadius == null || m.km <= Number(m.branch.deliveryRadius))
    .sort((a, b) => a.km - b.km);
  return covering[0] || null;
};

export const readStorage = (key) => {
  try { return localStorage.getItem(key); } catch { return null; }
};

export const writeStorage = (key, value) => {
  try { localStorage.setItem(key, value); } catch { /* private mode: the choice just isn't remembered */ }
};

// The saved cart for a branch, refreshed with current product details; other branches' items are dropped
export const loadCart = (username, branchId, products) => {
  let saved = [];
  try {
    // Carts saved before branches existed live under the key without a branch
    saved = JSON.parse(readStorage(`cart_${username}_${branchId}`) || readStorage(`cart_${username}`) || '[]');
  } catch { saved = []; }
  const current = new Map(products.map(p => [p.id, p]));
  return (Array.isArray(saved) ? saved : [])
    .filter(item => current.has(item.id))
    .map(item => ({ ...current.get(item.id), quantity: item.quantity }));
};
