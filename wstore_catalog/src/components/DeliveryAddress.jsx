import { MapPin, MessageSquare, Loader2 } from 'lucide-react';
import { canDeliver } from '../savedAddresses';

const savedDate = (value) => value
  ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
  : null;

const NOTICES = {
  expired: 'That code expired. Please try again.',
  'link-expired': 'Your saved sign-in has expired. Please verify again.',
  error: 'We could not start the check. Please try again in a moment.'
};

// Shown until we know who the visitor is: verify once through WhatsApp
function Verify({ verification, whatsappNumber }) {
  const { pending, notice, startVerifying, cancelVerifying } = verification;

  if (pending) {
    const message = encodeURIComponent(`Link catalog ${pending.code}`);
    return (
      <div className="verify-box">
        <p className="verify-step">Send this code from your WhatsApp, then tap <b>Yes</b> in the reply.</p>
        <p className="verify-code">{pending.code}</p>
        <a className="verify-btn" href={`https://wa.me/${whatsappNumber}?text=${message}`} target="_blank" rel="noreferrer">
          <MessageSquare size={18} /> Open WhatsApp
        </a>
        <p className="verify-wait"><Loader2 size={14} className="branch-spin" /> Waiting for your confirmation. Come back here afterwards.</p>
        <button type="button" className="address-forget" onClick={cancelVerifying}>Cancel</button>
      </div>
    );
  }

  return (
    <div className="verify-box">
      {NOTICES[notice] && <p className="verify-notice">{NOTICES[notice]}</p>}
      <button type="button" className="verify-btn verify-btn-outline" onClick={startVerifying} disabled={notice === 'starting'}>
        <MapPin size={18} /> {notice === 'starting' ? 'Please wait…' : 'Use my saved addresses'}
      </button>
      <p className="verify-wait">Verify once with WhatsApp. Or just order now and share your location in the chat.</p>
    </div>
  );
}

export default function DeliveryAddress({ customer, branch, selectedId, onSelect, onForget, available, verification, whatsappNumber }) {
  if (!customer) {
    return available ? <Verify verification={verification} whatsappNumber={whatsappNumber} /> : null;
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
