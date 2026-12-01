import { useState } from 'react';
import { Navigation, Loader2, Check } from 'lucide-react';
import { buildAddress, MAX_ACCURACY_M } from '../newAddress';
import { pickBranch } from '../branches';
import { canDeliver } from '../savedAddresses';
import { locationErrorMessage } from '../locationHelp';

export default function NewAddressForm({ initial, branch, branches, onSave, onCancel }) {
  const [house, setHouse] = useState(initial?.house || '');
  const [landmark, setLandmark] = useState(initial?.landmark || '');
  const [point, setPoint] = useState(initial ? { latitude: initial.latitude, longitude: initial.longitude } : null);
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState(null);
  const [triedSave, setTriedSave] = useState(false);

  const locate = () => {
    setProblem(null);
    if (!navigator.geolocation) {
      setProblem('This browser cannot share your location. Please share it in WhatsApp instead.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        if (coords.accuracy > MAX_ACCURACY_M) {
          setPoint(null);
          setProblem(`Your location is only accurate to about ${Math.round(coords.accuracy)} m. Turn on GPS or step near a window and try again, or share it in WhatsApp instead.`);
          return;
        }
        setPoint({ latitude: coords.latitude, longitude: coords.longitude });
      },
      (error) => {
        setLocating(false);
        const blocked = error?.code === 1;
        const message = locationErrorMessage(error, 'We could not get your location. Please try again, or share it in WhatsApp instead.');
        setProblem(blocked ? `${message} You can also share your location in WhatsApp instead.` : message);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const outOfArea = point && !canDeliver(branch, point);
  const other = outOfArea ? pickBranch(branches.filter(b => b.id !== branch?.id), point.latitude, point.longitude) : null;
  const missingHouse = !buildAddress({ house }).house;

  const save = (event) => {
    event.preventDefault();
    setTriedSave(true);
    if (!point || missingHouse || outOfArea) return;
    onSave(buildAddress({ house, landmark, ...point }));
  };

  return (
    <form className="new-address" onSubmit={save} noValidate>
      <span className="address-title">New address</span>

      <button type="button" className="verify-btn verify-btn-outline" onClick={locate} disabled={locating}>
        {locating ? <Loader2 size={18} className="branch-spin" /> : point ? <Check size={18} /> : <Navigation size={18} />}
        {locating ? 'Finding you…' : point ? 'Location captured (tap to update)' : 'Use my current location'}
      </button>
      <p className="new-address-note">Use this only if you are at the delivery address now.</p>
      {problem && <p className="new-address-error">{problem}</p>}
      {triedSave && !point && !problem && <p className="new-address-error">Please capture your location.</p>}
      {outOfArea && (
        <p className="new-address-error">
          {branch.name} doesn't deliver to this location.{other ? ` ${other.branch.name} does: change branch to order from there.` : ''}
        </p>
      )}

      <label className="new-address-field">
        House / flat name and number *
        <input type="text" value={house} maxLength={80} autoComplete="address-line1" onChange={e => setHouse(e.target.value)} />
      </label>
      {triedSave && missingHouse && <p className="new-address-error">Please enter the house or flat.</p>}

      <label className="new-address-field">
        Landmark (optional)
        <input type="text" value={landmark} maxLength={60} autoComplete="address-line2" onChange={e => setLandmark(e.target.value)} />
      </label>

      <button type="submit" className="verify-btn">Save address</button>
      <button type="button" className="address-skip" onClick={onCancel}>Not there now? Share it in WhatsApp instead</button>
    </form>
  );
}
