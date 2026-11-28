import { MapPin } from 'lucide-react';
import { canDeliver } from '../savedAddresses';

const savedDate = (value) => value
  ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
  : null;

export default function DeliveryAddress({ customer, branch, selectedId, onSelect, onForget, showHint }) {
  if (!customer) {
    return showHint
      ? <p className="address-hint">Open this catalog from the <b>Web Catalog</b> option in our WhatsApp menu to use your saved addresses.</p>
      : null;
  }

  return (
    <div className="address-section">
      <div className="address-header">
        <span className="address-title">Delivery address</span>
        <button type="button" className="address-forget" onClick={onForget}>
          Not you? (••••{customer.phoneHint})
        </button>
      </div>

      <div className="address-list">
        {customer.addresses.map((address, index) => {
          const reachable = canDeliver(branch, address);
          return (
            <label key={address.id} className={`address-option ${selectedId === address.id ? 'active' : ''} ${reachable ? '' : 'disabled'}`}>
              <input type="radio" name="delivery-address" checked={selectedId === address.id} disabled={!reachable} onChange={() => onSelect(address.id)} />
              <span className="address-body">
                <span className="address-text">{address.text || `Saved location ${index + 1}`}</span>
                <span className="address-meta">
                  {savedDate(address.savedOn) && <>Used {savedDate(address.savedOn)} · </>}
                  <a href={`https://maps.google.com/?q=${address.latitude},${address.longitude}`} target="_blank" rel="noreferrer">
                    <MapPin size={12} /> View map
                  </a>
                  {!reachable && <span className="address-out"> · Outside this branch's delivery area</span>}
                </span>
              </span>
            </label>
          );
        })}
        <label className={`address-option ${selectedId === null ? 'active' : ''}`}>
          <input type="radio" name="delivery-address" checked={selectedId === null} onChange={() => onSelect(null)} />
          <span className="address-body">
            <span className="address-text">A different address</span>
            <span className="address-meta">Share your location in WhatsApp after sending the order</span>
          </span>
        </label>
      </div>
    </div>
  );
}
