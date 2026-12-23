import { useState } from 'react';
import { Minus, PackageOpen, Plus, Scale, X } from 'lucide-react';
import { formatGrams, itemGrams, kgToGrams, lineAmount, weighedAmount } from '../weightSale';

/**
 * One product in the manual order's grid. Online products sell by the piece, and also by weight if they
 * have a price per kg; offline ones sell by weight only, and each weighing becomes its own line on the order.
 *
 * @param pack        The order line for pieces of this product, if any
 * @param weighings   The weighed lines of this product
 */
export default function ManualOrderProductCard({ product, pack, weighings, onAddPiece, onChangeQty, onAddWeight, onRemove }) {
    const byWeight = product.pricePerKg != null;
    const weightOnly = product.isOffline;
    const packsSoldOut = weightOnly || (product.stock != null && product.stock <= 0);
    const tracked = product.looseStockGrams != null;
    const looseLeft = tracked ? product.looseStockGrams - weighings.reduce((sum, w) => sum + itemGrams(w), 0) : Infinity;
    const looseSoldOut = tracked && product.looseStockGrams <= 0;
    const soldOut = packsSoldOut && (!byWeight || looseSoldOut);
    const atMax = pack && product.stock != null && pack.quantity >= product.stock;

    const [mode, setMode] = useState(byWeight && packsSoldOut ? 'weight' : 'piece');
    const [weight, setWeight] = useState('');
    const grams = kgToGrams(weight);
    const tooMuch = grams > looseLeft;
    const selected = pack || weighings.length > 0;

    const addWeight = () => {
        if (!grams || tooMuch) return;
        onAddWeight(product, grams);
        setWeight('');
    };

    const modeButton = (value, label, count) => (
        <button type="button" aria-pressed={mode === value} onClick={() => setMode(value)} style={{
            flex: 1, padding: '6px 4px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
            background: mode === value ? 'white' : 'transparent', color: mode === value ? 'var(--accent)' : 'var(--text-muted)',
            boxShadow: mode === value ? '0 1px 3px rgba(0,0,0,0.12)' : 'none'
        }}>{label}{count > 0 ? ` (${count})` : ''}</button>
    );

    return (
        <div style={{
            border: `2px solid ${selected ? 'var(--accent)' : 'var(--border-color)'}`, borderRadius: '16px',
            overflow: 'hidden', background: 'white', display: 'flex', flexDirection: 'column', opacity: soldOut ? 0.6 : 1
        }}>
            <div style={{ position: 'relative', aspectRatio: '1 / 1', background: '#f1f5f9' }}>
                {product.image ? (
                    <img src={product.image} alt={product.name} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                        <PackageOpen size={36} style={{ opacity: 0.4 }} />
                    </div>
                )}
                {(soldOut || (packsSoldOut && !weightOnly)) && (
                    <span style={{ position: 'absolute', top: '8px', left: '8px', background: '#fee2e2', color: '#991b1b', fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '999px' }}>
                        {soldOut ? 'Out of stock' : 'No packs left'}
                    </span>
                )}
            </div>
            <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: '14px', lineHeight: 1.3 }}>{product.name}</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800 }}>{weightOnly ? `₹${product.pricePerKg}/kg` : `₹${product.price}`}</span>
                    {!weightOnly && product.mrp > product.price && <span style={{ fontSize: '12px', color: 'var(--text-muted)', textDecoration: 'line-through' }}>₹{product.mrp}</span>}
                    {byWeight && !weightOnly && <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>₹{product.pricePerKg}/kg offline</span>}
                </div>
                <div style={{ marginTop: 'auto', paddingTop: '4px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {byWeight && !weightOnly && (
                        <div style={{ display: 'flex', gap: '4px', padding: '3px', borderRadius: '10px', background: 'var(--bg-app)' }}>
                            {modeButton('piece', 'Piece', pack?.quantity)}
                            {modeButton('weight', 'Weight', weighings.length)}
                        </div>
                    )}

                    {mode === 'piece' || !byWeight ? (
                        pack ? (
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--accent-light)', borderRadius: '10px', padding: '4px' }}>
                                <button type="button" className="btn-outline" style={{ padding: '6px' }} aria-label="One less" onClick={() => pack.quantity <= 1 ? onRemove(pack.key) : onChangeQty(pack.key, -1)}><Minus size={14} /></button>
                                <span style={{ fontWeight: 700 }}>{pack.quantity}</span>
                                <button type="button" className="btn-outline" style={{ padding: '6px' }} aria-label="One more" disabled={atMax} onClick={() => onChangeQty(pack.key, 1)}><Plus size={14} /></button>
                            </div>
                        ) : (
                            <button type="button" className="btn-outline" style={{ width: '100%', justifyContent: 'center' }} disabled={packsSoldOut} onClick={() => onAddPiece(product.id)}>
                                <Plus size={14} /> Add
                            </button>
                        )
                    ) : (
                        <>
                            {weighings.map(line => (
                                <div key={line.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px', background: 'var(--accent-light)', borderRadius: '8px', padding: '4px 8px', fontSize: '12px', fontWeight: 600 }}>
                                    <span>{formatGrams(itemGrams(line))}</span>
                                    <span style={{ marginLeft: 'auto' }}>₹{lineAmount(line)}</span>
                                    <button type="button" aria-label={`Remove ${formatGrams(itemGrams(line))}`} onClick={() => onRemove(line.key)} style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '2px', display: 'flex' }}><X size={14} /></button>
                                </div>
                            ))}
                            <div style={{ display: 'flex', gap: '6px' }}>
                                <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
                                    <input type="text" inputMode="decimal" placeholder="0.000" aria-label={`Weight of ${product.name} in kg`}
                                        value={weight} disabled={looseSoldOut} onChange={e => setWeight(e.target.value)}
                                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addWeight(); } }}
                                        style={{ width: '100%', boxSizing: 'border-box', padding: '8px 28px 8px 10px', borderRadius: '10px', border: '1px solid var(--border-color)', fontSize: '14px', fontWeight: 600 }} />
                                    <span style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', fontSize: '12px', color: 'var(--text-muted)' }}>kg</span>
                                </div>
                                <button type="button" className="btn-outline" style={{ padding: '8px' }} aria-label="Add this weight" disabled={!grams || tooMuch} onClick={addWeight}><Plus size={14} /></button>
                            </div>
                            <div style={{ fontSize: '11px', minHeight: '16px', color: tooMuch || (weight && grams === null) ? 'var(--danger)' : 'var(--text-muted)' }}>
                                {looseSoldOut ? 'No offline stock left'
                                    : weight && grams === null ? 'Enter kg, like 1.340'
                                    : tooMuch ? `Only ${formatGrams(looseLeft)} left`
                                    : grams ? `= ₹${weighedAmount(grams, product.pricePerKg)}`
                                    : tracked ? `${formatGrams(looseLeft)} available`
                                    : <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Scale size={12} /> Type the scale reading</span>}
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
