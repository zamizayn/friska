// Saved WhatsApp addresses in the web catalog.
// The link from WhatsApp carries a signed key after '#'. We keep that key (never a phone number)
// on the device; the server renews it on each visit, so it lapses 90 days after the last one.
import { useEffect, useState } from 'react';
import { distanceKm, readStorage, writeStorage } from './branches';

const storageKey = (username) => `catalog_key_${username}`;

const removeStorage = (key) => {
  try { localStorage.removeItem(key); } catch { /* nothing stored */ }
};

// Saves a key arriving in the link and strips it from the address bar, so sharing the page doesn't share it
export const takeKeyFromLink = (username) => {
  const match = window.location.hash.match(/(?:^#|&)k=([A-Za-z0-9._-]+)/);
  if (!match) return;
  writeStorage(storageKey(username), match[1]);
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
};

export const useSavedAddresses = (apiBase, username) => {
  const [customer, setCustomer] = useState(null);
  const [linkVisit, setLinkVisit] = useState(0);

  // A new link opened while the catalog is already showing only changes the '#' part
  useEffect(() => {
    const onHashChange = () => setLinkVisit(v => v + 1);
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    setCustomer(null);
    if (!username) return;
    takeKeyFromLink(username);
    const key = readStorage(storageKey(username));
    if (!key) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${apiBase}/catalog/${encodeURIComponent(username)}/addresses`, {
          headers: { Authorization: `Bearer ${key}` }
        });
        if (res.status === 401) return removeStorage(storageKey(username));   // expired or invalid
        if (!res.ok) return;                                                  // try again next visit
        const body = await res.json();
        // Not if they tapped "Not you?" while this was loading
        if (cancelled || readStorage(storageKey(username)) !== key) return;
        if (body.key) writeStorage(storageKey(username), body.key);
        setCustomer({ phoneHint: body.phoneHint, addresses: body.addresses || [] });
      } catch { /* offline: the catalog still works without saved addresses */ }
    })();
    return () => { cancelled = true; };
  }, [apiBase, username, linkVisit]);

  const forget = () => {
    removeStorage(storageKey(username));
    setCustomer(null);
  };

  return { customer, forget };
};

export const canDeliver = (branch, address) => {
  if (!branch || branch.latitude == null || branch.longitude == null || branch.deliveryRadius == null) return true;
  const km = distanceKm(Number(branch.latitude), Number(branch.longitude), address.latitude, address.longitude);
  return km <= Number(branch.deliveryRadius);
};

// One line for the order message; square brackets are reserved for the bot's references
export const addressLine = (address) =>
  (address.text || 'Saved location').replace(/[[\]]/g, '').replace(/\s+/g, ' ').slice(0, 120);
