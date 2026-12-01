import { useState } from 'react';
import { MapPin, Navigation, X, Loader2 } from 'lucide-react';
import { pickBranch } from '../branches';
import { locationErrorMessage } from '../locationHelp';

export default function BranchPicker({ branches, selectedId, onSelect, onClose }) {
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState(null);
  const canLocate = typeof navigator !== 'undefined' && !!navigator.geolocation
    && branches.some(b => b.latitude != null && b.longitude != null);

  const useMyLocation = () => {
    setLocating(true);
    setMessage(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        const match = pickBranch(branches, coords.latitude, coords.longitude);
        if (match) onSelect(match.branch.id);
        else setMessage('None of our branches deliver to your location yet. You can still pick one to browse.');
      },
      (error) => {
        setLocating(false);
        setMessage(locationErrorMessage(error, 'We could not read your location. Please pick a branch below.'));
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="modal-overlay" onClick={onClose || undefined}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Choose your branch</h2>
          {onClose && (
            <button className="close-btn" onClick={onClose} aria-label="Close">
              <X size={24} strokeWidth={2.5} />
            </button>
          )}
        </div>
        <p className="branch-picker-hint">Products and prices can differ between branches.</p>

        {canLocate && (
          <button type="button" className="branch-locate-btn" onClick={useMyLocation} disabled={locating}>
            {locating ? <Loader2 size={18} className="branch-spin" /> : <Navigation size={18} />}
            {locating ? 'Finding your branch…' : 'Use my location'}
          </button>
        )}
        {message && <p className="branch-picker-message">{message}</p>}

        <div className="branch-list">
          {branches.map(b => (
            <button type="button" key={b.id} className={`branch-option ${b.id === selectedId ? 'active' : ''}`} onClick={() => onSelect(b.id)}>
              <MapPin size={18} />
              <span>
                <span className="branch-option-name">{b.name}</span>
                {b.address && <span className="branch-option-address">{b.address}</span>}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
