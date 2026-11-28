// Saved WhatsApp addresses in the web catalog.
// The visitor proves who they are through WhatsApp, either with the personal link from the bot's menu
// (a signed key after '#') or with "Use my saved addresses" (a code they send and confirm). We keep
// that key (never a phone number) on the device; the server renews it on each visit, so it lapses
// 90 days after the last one.
import { useCallback, useEffect, useState } from 'react';
import { distanceKm, readStorage, writeStorage } from './branches';

const keyName = (username) => `catalog_key_${username}`;
const pendingName = (username) => `catalog_link_${username}`;
const POLL_MS = 3000;

// Some in-app and private browsers block storage: keep a copy in memory for this visit
const memory = new Map();
const load = (name) => readStorage(name) ?? memory.get(name) ?? null;
const save = (name, value) => {
  memory.set(name, value);
  writeStorage(name, value);
};
const drop = (name) => {
  memory.delete(name);
  try { localStorage.removeItem(name); } catch { /* nothing stored */ }
};

const loadPending = (username) => {
  try {
    const pending = JSON.parse(load(pendingName(username)) || 'null');
    if (pending && pending.expiresAt > Date.now()) return pending;
  } catch { /* unreadable: start again */ }
  drop(pendingName(username));
  return null;
};

// Saves a key arriving in the link and strips it from the address bar, so sharing the page doesn't share it
const takeKeyFromLink = (username) => {
  const match = window.location.hash.match(/(?:^#|&)k=([A-Za-z0-9._-]+)/);
  if (!match) return;
  save(keyName(username), match[1]);
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
};

export const useSavedAddresses = (apiBase, username) => {
  const [customer, setCustomer] = useState(null);
  // True until we know whether this device is already signed in, so nothing asks too early
  const [checking, setChecking] = useState(true);
  const [refresh, setRefresh] = useState(0);
  // A verification in progress: { code, pollToken, expiresAt }
  const [pending, setPending] = useState(null);
  // 'starting' | 'expired' | 'error' | 'link-expired' | null
  const [notice, setNotice] = useState(null);
  const base = username ? `${apiBase}/catalog/${encodeURIComponent(username)}` : null;

  // A new link opened while the catalog is already showing only changes the '#' part
  useEffect(() => {
    const onHashChange = () => setRefresh(v => v + 1);
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Phones may reload the tab while the customer is in WhatsApp: pick the verification back up
  useEffect(() => {
    setPending(username ? loadPending(username) : null);
  }, [username]);

  useEffect(() => {
    setCustomer(null);
    if (!base) return;
    takeKeyFromLink(username);
    const key = load(keyName(username));
    if (!key) {
      setChecking(false);
      return;
    }
    setChecking(true);

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${base}/addresses`, { headers: { Authorization: `Bearer ${key}` } });
        if (res.status === 401) {                       // expired or invalid
          drop(keyName(username));
          if (!cancelled) setNotice('link-expired');
          return;
        }
        if (!res.ok) return;                            // try again next visit
        const body = await res.json();
        // Not if they tapped "Not you?" while this was loading
        if (cancelled || load(keyName(username)) !== key) return;
        if (body.key) save(keyName(username), body.key);
        setNotice(null);
        setCustomer({ phoneHint: body.phoneHint, addresses: body.addresses || [] });
      } catch { /* offline: the catalog still works without saved addresses */ } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => { cancelled = true; };
  }, [base, username, refresh]);

  const stopVerifying = useCallback((why = null) => {
    drop(pendingName(username));
    setPending(null);
    setNotice(why);
  }, [username]);

  // Wait for the confirmation in WhatsApp; check at once when the customer comes back to this tab
  useEffect(() => {
    if (!pending || !base) return;
    let done = false;
    let busy = false;
    const check = async () => {
      if (done || busy) return;
      if (Date.now() >= pending.expiresAt) return stopVerifying('expired');
      busy = true;
      try {
        const res = await fetch(`${base}/link-requests/status`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pollToken: pending.pollToken })
        });
        if (!res.ok || done) return;
        const body = await res.json();
        if (body.status === 'approved' && body.key) {
          save(keyName(username), body.key);
          stopVerifying();
          setRefresh(v => v + 1);
        } else if (body.status === 'expired') {
          stopVerifying('expired');
        }
      } catch { /* offline for a moment: the next check will retry */ } finally {
        busy = false;
      }
    };
    const timer = setInterval(check, POLL_MS);
    document.addEventListener('visibilitychange', check);
    check();
    return () => {
      done = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [pending, base, username, stopVerifying]);

  const startVerifying = async () => {
    setNotice('starting');
    try {
      const res = await fetch(`${base}/link-requests`, { method: 'POST' });
      if (!res.ok) return setNotice('error');
      const body = await res.json();
      const next = { code: body.code, pollToken: body.pollToken, expiresAt: Date.now() + body.expiresInSeconds * 1000 };
      save(pendingName(username), JSON.stringify(next));
      setNotice(null);
      setPending(next);
    } catch {
      setNotice('error');
    }
  };

  const forget = () => {
    drop(keyName(username));
    stopVerifying();
    setCustomer(null);
  };

  return { customer, checking, forget, pending, notice, startVerifying, cancelVerifying: () => stopVerifying() };
};

export const canDeliver = (branch, address) => {
  if (!branch || branch.latitude == null || branch.longitude == null || branch.deliveryRadius == null) return true;
  const km = distanceKm(Number(branch.latitude), Number(branch.longitude), address.latitude, address.longitude);
  return km <= Number(branch.deliveryRadius);
};

// One line for the order message; square brackets are reserved for the bot's references
export const addressLine = (address) =>
  (address.text || 'Saved location').replace(/[[\]]/g, '').replace(/\s+/g, ' ').slice(0, 120);
