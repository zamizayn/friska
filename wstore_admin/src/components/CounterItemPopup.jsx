import { useRef, useState } from 'react';
import { Delete, Minus, Plus, X } from 'lucide-react';
import { weighEntry } from '../counterSale';
import { formatGrams, isWeighed } from '../weightSale';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'];

/**
 * Sells one product at the counter. By weight, typing the weight fills in the amount and typing the amount
 * fills in the weight. Products with a price per piece can be sold by the piece as well.
 *
 * @param line       The bill line being changed, or null for a new one
 * @param gramsLeft  Offline stock this line can use (Infinity = not tracked)
 * @param onSave     Called with { grams } or { pieces }
 */
export default function CounterItemPopup({ product, line, gramsLeft, onSave, onClose }) {
    const canWeigh = product.pricePerKg != null;
    const canPiece = !product.isOffline;
    const piecesLeft = product.stock ?? Infinity;
    const weightSoldOut = gramsLeft <= 0;
    const startByWeight = line ? isWeighed(line) : canWeigh && !(weightSoldOut && canPiece && piecesLeft > 0);

    const [byWeight, setByWeight] = useState(startByWeight);
    const [field, setField] = useState('weight');
    const [text, setText] = useState(line && isWeighed(line) ? String(line.quantity) : '');
    const [pieces, setPieces] = useState(line && !isWeighed(line) ? line.quantity : 1);
    // The next key replaces what is in the box, like typing over selected text
    const [replaceNext, setReplaceNext] = useState(true);
    const boxes = { weight: useRef(null), amount: useRef(null) };

    const entry = weighEntry(field, text, product.pricePerKg);
    const shown = {
        weight: field === 'weight' ? text : entry ? (entry.grams / 1000).toFixed(3) : '',
        amount: field === 'amount' ? text : entry ? String(entry.amount) : ''
    };

    const type = (value) => {
        if (!/^\d*\.?\d*$/.test(value)) return;
        setText(value);
        setReplaceNext(false);
    };

    const choose = (name) => {
        if (name !== field) {
            setText(shown[name]);
            setField(name);
        }
        setReplaceNext(true);
        boxes[name].current?.select();
    };

    const press = (key) => {
        if (key === 'back') return type(replaceNext ? '' : text.slice(0, -1));
        type((replaceNext ? '' : text) + key);
    };

    const problem = !byWeight
        ? (piecesLeft <= 0 ? 'No packs left' : null)
        : weightSoldOut ? 'No offline stock left'
        : entry && entry.grams > gramsLeft ? `Only ${formatGrams(gramsLeft)} left`
        : text && !entry && Number(text) > 0 ? (field === 'weight' ? 'Use kg with up to 3 decimals, like 1.340' : 'Use rupees, like 300')
        : null;
    const ready = !problem && (byWeight ? entry : pieces > 0);
    const total = byWeight ? entry?.amount ?? 0 : product.price * pieces;

    const save = (e) => {
        e.preventDefault();
        if (ready) onSave(byWeight ? { grams: entry.grams } : { pieces });
    };

    const box = (name, label, prefix, suffix, placeholder) => (
        <label className={`counter-entry ${field === name ? 'active' : ''}`}>
            <span>{label}</span>
            <div>
                {prefix && <b>{prefix}</b>}
                {/* inputMode none keeps the tablet's own keyboard from covering the popup; a real keyboard still works */}
                <input ref={boxes[name]} type="text" inputMode="none" autoComplete="off" placeholder={placeholder} autoFocus={name === 'weight'}
                    value={shown[name]} onFocus={() => choose(name)} onChange={e => { setField(name); type(e.target.value); }} />
                {suffix && <b>{suffix}</b>}
            </div>
        </label>
    );

    return (
        <div className="modal-overlay active" onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
            <form className="modal counter-popup" role="dialog" aria-label={product.name} onSubmit={save}>
                <div className="counter-popup-head">
                    <div>
                        <h2>{product.name}</h2>
                        <p>{byWeight ? `₹${product.pricePerKg} per kg` : `₹${product.price} each`}
                            {byWeight && Number.isFinite(gramsLeft) && ` · ${formatGrams(Math.max(0, gramsLeft))} in stock`}
                            {!byWeight && Number.isFinite(piecesLeft) && ` · ${piecesLeft} in stock`}</p>
                    </div>
                    <button type="button" className="counter-icon" aria-label="Close" onClick={onClose}><X size={26} /></button>
                </div>

                {canWeigh && canPiece && !line && (
                    <div className="counter-switch">
                        {[[true, 'By weight'], [false, 'By piece']].map(([value, label]) => (
                            <button key={label} type="button" aria-pressed={byWeight === value} onClick={() => setByWeight(value)}>{label}</button>
                        ))}
                    </div>
                )}

                {byWeight ? (
                    <div className="counter-weigh">
                        <div className="counter-entries">
                            {box('weight', 'Weight', null, 'kg', '0.000')}
                            {box('amount', 'Amount', '₹', null, '0')}
                        </div>
                        <div className="counter-keys">
                            {KEYS.map(key => (
                                // Keeps the cursor in the box while the keys are tapped
                                <button key={key} type="button" aria-label={key === 'back' ? 'Delete last digit' : key}
                                    onMouseDown={e => e.preventDefault()} onClick={() => press(key)}>
                                    {key === 'back' ? <Delete size={26} /> : key}
                                </button>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="counter-pieces">
                        <button type="button" aria-label="One less" disabled={pieces <= 1} onClick={() => setPieces(n => n - 1)}><Minus size={32} /></button>
                        <strong>{pieces}</strong>
                        <button type="button" aria-label="One more" disabled={pieces >= piecesLeft} onClick={() => setPieces(n => n + 1)}><Plus size={32} /></button>
                    </div>
                )}

                <p className="counter-problem" role="alert">{problem}</p>
                <button type="submit" className="counter-main" disabled={!ready}>{line ? 'Update' : 'Add to bill'} · ₹{total}</button>
            </form>
        </div>
    );
}
