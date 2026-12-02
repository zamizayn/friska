import { useState } from 'react';

const MAX_NOTE = 1000;

/**
 * Add, edit or remove the business's note about a customer. Used on both the Customers and Orders pages,
 * which save to the same note, so it shows in both places.
 *
 * `onSave(text)` persists the note (an empty string removes it) and should throw with a readable message
 * on failure; the modal stays open on errors so the text isn't lost.
 */
export default function CustomerNoteModal({ name, phone, note, onSave, onClose }) {
    const [text, setText] = useState(note || '');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const save = async (value) => {
        setSaving(true);
        setError('');
        try {
            await onSave(value);
        } catch (e) {
            setError(e.message || 'Failed to save the note');
            setSaving(false);
        }
    };

    return (
        <div className="modal-overlay active" onClick={(e) => { if (e.target === e.currentTarget && !saving) onClose(); }}>
            <div className="modal" style={{ maxWidth: '480px', width: '92%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <div>
                        <h3 style={{ margin: 0 }}>Customer Note</h3>
                        <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>{name || 'Anonymous User'} · +{String(phone || '').replace(/^\+/, '')}</p>
                    </div>
                    <button className="btn-outline" style={{ border: 'none', padding: '4px' }} disabled={saving} onClick={onClose}>✕</button>
                </div>
                <div className="input-group">
                    <textarea
                        autoFocus
                        rows={5}
                        maxLength={MAX_NOTE}
                        placeholder="e.g. Prefers skinless cuts. Call before delivery."
                        value={text}
                        onChange={e => setText(e.target.value)}
                        style={{ width: '100%', resize: 'vertical' }}
                    />
                    <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '6px 0 0' }}>
                        Visible only to your team, on the Customers page and on this customer's orders. {text.length}/{MAX_NOTE}
                    </p>
                    {error && <p style={{ fontSize: '13px', color: 'var(--danger)', margin: '8px 0 0' }}>{error}</p>}
                </div>
                <div className="modal-actions" style={{ marginTop: '16px' }}>
                    {note && (
                        <button type="button" className="btn-outline" style={{ color: 'var(--danger)' }} disabled={saving} onClick={() => save('')}>Remove</button>
                    )}
                    <button type="button" className="btn-outline" style={{ flex: 1 }} disabled={saving} onClick={onClose}>Cancel</button>
                    <button type="button" className="btn-primary" style={{ flex: 2, justifyContent: 'center' }} disabled={saving || (!text.trim() && !note)} onClick={() => save(text)}>
                        {saving ? 'Saving...' : 'Save Note'}
                    </button>
                </div>
            </div>
        </div>
    );
}
