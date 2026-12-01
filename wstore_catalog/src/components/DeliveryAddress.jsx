import { useEffect, useState } from 'react';
import { MapPin, MessageSquare, Loader2, Plus } from 'lucide-react';
import { canDeliver } from '../savedAddresses';
import NewAddressForm from './NewAddressForm';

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
      <p className="verify-wait">Verify once with WhatsApp to see addresses you used before.</p>
    </div>
  );
}

function AddressOption({ address, label, selected, reachable, onSelect, children }) {
  return (
    <label className={`address-option ${selected ? 'active' : ''} ${reachable ? '' : 'disabled'}`}>
      <input type="radio" name="delivery-address" checked={selected} disabled={!reachable} onChange={onSelect} />
      <span className="address-body">
        <span className="address-text">{address.text || label}</span>
        <span className="address-meta">
          {children}
          <a href={`https://maps.google.com/?q=${address.latitude},${address.longitude}`} target="_blank" rel="noreferrer">
            <MapPin size={12} /> View map
          </a>
          {!reachable && <span className="address-out"> · Outside this branch's delivery area</span>}
        </span>
      </span>
    </label>
  );
}

export default function DeliveryAddress({
  customer, branch, branches, selectedId, onSelect, onForget, available, verification, whatsappNumber,
  newAddress, onSaveNewAddress, onRemoveNewAddress, onEditingChange
}) {
  const [editing, setEditing] = useState(false);

  // Lets the cart hold the order while the form is open (and release it if this closes)
  useEffect(() => {
    onEditingChange?.(editing);
    return () => onEditingChange?.(false);
  }, [editing]);

  if (editing) {
    return (
      <div className="address-section">
        <NewAddressForm
          initial={newAddress}
          branch={branch}
          branches={branches}
          onSave={(address) => { onSaveNewAddress(address); setEditing(false); }}
          onCancel={() => { onSelect(null); setEditing(false); }}
        />
      </div>
    );
  }

  const saved = customer?.addresses || [];

  return (
    <div className="address-section">
      <div className="address-header">
        <span className="address-title">Delivery address</span>
        {customer && (
          <button type="button" className="address-forget" onClick={onForget}>
            Not you? (••••{customer.phoneHint})
          </button>
        )}
      </div>

      {!customer && available && <Verify verification={verification} whatsappNumber={whatsappNumber} />}

      <div className="address-list">
        {newAddress && (
          <div className="address-new-item">
            <AddressOption address={newAddress} selected={selectedId === 'new'} reachable={canDeliver(branch, newAddress)} onSelect={() => onSelect('new')}>
              New ·{' '}
            </AddressOption>
            <div className="address-actions">
              <button type="button" className="address-forget" onClick={() => setEditing(true)}>Edit</button>
              <button type="button" className="address-forget" onClick={onRemoveNewAddress}>Remove</button>
            </div>
          </div>
        )}
        {saved.map((address, index) => (
          <AddressOption key={address.id} address={address} label={`Saved location ${index + 1}`} selected={selectedId === address.id}
            reachable={canDeliver(branch, address)} onSelect={() => onSelect(address.id)}>
            {savedDate(address.savedOn) && <>Used {savedDate(address.savedOn)} · </>}
          </AddressOption>
        ))}
      </div>

      {!newAddress && (
        <button type="button" className="address-add" onClick={() => setEditing(true)}>
          <Plus size={18} /> Add new address
        </button>
      )}
      {selectedId === null && (
        <p className="new-address-note">No address selected: we'll ask for your location in WhatsApp after you send the order.</p>
      )}
    </div>
  );
}
