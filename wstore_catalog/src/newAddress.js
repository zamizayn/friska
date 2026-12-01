// A delivery address added in the catalog: the current location plus typed details. It is kept on
// this device and sent with the order; the bot then saves it against the customer's WhatsApp number.
import { distanceKm, readStorage, writeStorage } from './branches';

// GPS worse than this is too vague to deliver to
export const MAX_ACCURACY_M = 100;
const MAX_HOUSE = 80;
const MAX_LANDMARK = 60;

const storageName = (username) => `catalog_new_address_${username}`;

// Square brackets are reserved for the bot's markers; keep everything on one line
const clean = (value, max) => String(value || '').replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

export const buildAddress = ({ house, landmark, latitude, longitude }) => {
  const h = clean(house, MAX_HOUSE);
  const l = clean(landmark, MAX_LANDMARK);
  return { id: 'new', house: h, landmark: l, text: l ? `${h}, near ${l}` : h, latitude, longitude };
};

export const loadNewAddress = (username) => {
  try {
    const saved = JSON.parse(readStorage(storageName(username)) || 'null');
    return saved?.house && Number.isFinite(saved.latitude) && Number.isFinite(saved.longitude) ? buildAddress(saved) : null;
  } catch {
    return null;
  }
};

export const storeNewAddress = (username, address) => {
  if (address) {
    writeStorage(storageName(username), JSON.stringify(address));
    return;
  }
  try { localStorage.removeItem(storageName(username)); } catch { /* nothing stored */ }
};

// Once the server lists it among the saved addresses, the local copy would only be a duplicate
export const alreadySaved = (address, savedAddresses = []) => savedAddresses.some(saved =>
  saved.text && saved.text.trim().toLowerCase() === address.text.toLowerCase()
  && distanceKm(saved.latitude, saved.longitude, address.latitude, address.longitude) <= 0.05);

// The two lines of the order message that carry it
export const newAddressLines = (address) =>
  `\n📍 Deliver to: ${address.text} [N]\n🗺️ https://maps.google.com/?q=${address.latitude.toFixed(6)},${address.longitude.toFixed(6)} [N]`;
