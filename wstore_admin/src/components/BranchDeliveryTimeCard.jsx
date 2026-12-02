import { useEffect, useState } from 'react';
import { Clock, Save } from 'lucide-react';
import { API_ENDPOINTS, getHeaders } from '../apiConfig';
import { DELIVERY_UNITS, toDeliveryForm, fromDeliveryForm, formatDeliveryTime } from '../deliveryTime';

/**
 * Dashboard card: pick a branch and set the estimated delivery time customers see in the
 * web catalog and on WhatsApp. Blank clears it. The branch list is already scoped by role
 * (a branch login only gets its own branch).
 */
export default function BranchDeliveryTimeCard() {
    const [branches, setBranches] = useState([]);
    const [branchId, setBranchId] = useState('');
    const [form, setForm] = useState({ amount: '', unit: 'hours' });
    const [status, setStatus] = useState({ state: 'idle', message: '' }); // idle | loading | saving | saved | error

    const selectBranch = (id, list = branches) => {
        setBranchId(String(id));
        setForm(toDeliveryForm(list.find(b => String(b.id) === String(id))?.deliveryTimeMinutes));
        setStatus({ state: 'idle', message: '' });
    };

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setStatus({ state: 'loading', message: '' });
            try {
                const res = await fetch(API_ENDPOINTS.BRANCHES, { headers: getHeaders() });
                if (!res.ok) throw new Error('Could not load branches');
                const list = await res.json();
                if (cancelled) return;
                setBranches(list);
                // Start on the branch picked elsewhere in the admin, if it's one of these
                const preferred = localStorage.getItem('selectedBranchId');
                const first = list.find(b => String(b.id) === preferred) || list[0];
                if (first) selectBranch(first.id, list);
                else setStatus({ state: 'idle', message: '' });
            } catch (e) {
                if (!cancelled) setStatus({ state: 'error', message: e.message });
            }
        })();
        return () => { cancelled = true; };
    }, []);

    const handleSave = async (e) => {
        e.preventDefault();
        const parsed = fromDeliveryForm(form.amount, form.unit);
        if (parsed.error) return setStatus({ state: 'error', message: parsed.error });

        setStatus({ state: 'saving', message: '' });
        try {
            const res = await fetch(`${API_ENDPOINTS.BRANCHES}/${branchId}`, {
                method: 'PUT',
                headers: getHeaders(),
                body: JSON.stringify({ deliveryTimeMinutes: parsed.minutes === '' ? null : Number(parsed.minutes) })
            });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(body.error || 'Could not save the delivery time');

            const saved = body.deliveryTimeMinutes ?? null;
            setBranches(prev => prev.map(b => String(b.id) === branchId ? { ...b, deliveryTimeMinutes: saved } : b));
            setForm(toDeliveryForm(saved));
            setStatus({
                state: 'saved',
                message: saved ? `Customers will see "Delivers in ${formatDeliveryTime(saved)}"` : 'Delivery time removed'
            });
        } catch (err) {
            setStatus({ state: 'error', message: err.message });
        }
    };

    const current = branches.find(b => String(b.id) === branchId);
    const busy = status.state === 'loading' || status.state === 'saving';

    return (
        <div className="white-card" style={{ marginTop: '32px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: '#dcfce7', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Clock size={18} />
                </div>
                <div style={{ minWidth: 0 }}>
                    <h3 style={{ fontSize: '16px' }}>Delivery Time</h3>
                    <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>Shown to customers in the catalog and on WhatsApp</p>
                </div>
            </div>

            {status.state === 'loading' && <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Loading branches...</p>}

            {status.state !== 'loading' && branches.length === 0 && (
                <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                    {status.state === 'error' ? status.message : 'Add a branch first to set its delivery time.'}
                </p>
            )}

            {branches.length > 0 && (
                <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {branches.length > 1 ? (
                        <div className="input-group" style={{ marginBottom: 0 }}>
                            <label>Branch</label>
                            <select value={branchId} onChange={e => selectBranch(e.target.value)} disabled={busy}>
                                {branches.map(b => (
                                    <option key={b.id} value={b.id}>
                                        {b.name}{formatDeliveryTime(b.deliveryTimeMinutes) ? ` (${formatDeliveryTime(b.deliveryTimeMinutes)})` : ''}
                                    </option>
                                ))}
                            </select>
                        </div>
                    ) : (
                        <div style={{ fontSize: '13px', fontWeight: 600 }}>{current?.name}</div>
                    )}

                    <div className="input-group" style={{ marginBottom: 0 }}>
                        <label>Delivers in</label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <input
                                type="number" min="1" step="1" placeholder="e.g. 2"
                                style={{ flex: 1, minWidth: 0 }}
                                value={form.amount}
                                onChange={e => setForm({ ...form, amount: e.target.value })}
                                onWheel={e => e.target.blur()}
                                disabled={busy}
                            />
                            <select style={{ width: '110px' }} value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })} disabled={busy}>
                                {DELIVERY_UNITS.map(u => <option key={u.value} value={u.value}>{u.label}</option>)}
                            </select>
                        </div>
                        <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '8px' }}>Leave blank and save to hide the delivery time for this branch.</p>
                    </div>

                    {status.message && status.state !== 'loading' && (
                        <p style={{ fontSize: '12px', fontWeight: 600, color: status.state === 'error' ? 'var(--danger)' : '#10b981' }}>{status.message}</p>
                    )}

                    <button type="submit" className="btn-primary" style={{ justifyContent: 'center' }} disabled={busy || !branchId}>
                        <Save size={16} /> {status.state === 'saving' ? 'Saving...' : 'Save Delivery Time'}
                    </button>
                </form>
            )}
        </div>
    );
}
