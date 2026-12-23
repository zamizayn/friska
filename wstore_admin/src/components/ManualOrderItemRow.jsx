import { useState } from 'react';
import { PackageOpen, Trash2 } from 'lucide-react';
import { formatGrams, isWeighed, itemGrams, kgToGrams, lineAmount } from '../weightSale';

/**
 * One line on the manual order's customer details step. A product with a price per kg can be switched
 * between Piece and Weight here, and its weight typed or corrected without going back to the products.
 *
 * @param product       The line's product, if it is still listed
 * @param otherGrams    Weight of the same product on other lines, which uses the same loose stock
 * @param canBePiece    False when the product already has a line sold by the piece
 */
export default function ManualOrderItemRow({ item, product, otherGrams, canBePiece, onChangeQty, onSetWeight, onSellByWeight, onSellByPiece, onRemove }) {
    const weighed = isWeighed(item);
    const [weight, setWeight] = useState(weighed && item.quantity > 0 ? String(item.quantity) : '');
    const grams = kgToGrams(weight);
    const byWeight = product?.pricePerKg != null;
    const looseLeft = product?.looseStockGrams != null ? product.looseStockGrams - otherGrams : Infinity;
    const packsSoldOut = product?.stock != null && product.stock <= 0;

    // An unfinished or invalid weight counts as 0, which stops the order from being placed
    const typeWeight = (text) => {
        setWeight(text);
        onSetWeight(item.key, kgToGrams(text) || 0);
    };

    const problem = weight && !grams ? 'Enter kg above 0, like 1.340'
        : grams > looseLeft ? `Only ${formatGrams(Math.max(0, looseLeft))} left`
        : null;

    const modeButton = (label, active, disabled, onClick) => (
        <button type="button" aria-pressed={active} disabled={disabled} onClick={active ? undefined : onClick} style={{
            padding: '5px 12px', borderRadius: '8px', border: 'none', fontSize: '12px', fontWeight: 700,
            cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1,
            background: active ? 'var(--accent)' : 'white', color: active ? 'white' : 'var(--text-muted)'
        }}>{label}</button>
    );

    return (
        <div style={{ padding: '12px', background: 'var(--bg-app)', borderRadius: '12px', marginBottom: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                    {item.image ? (
                        <img src={item.image} alt={item.name} style={{ width: '44px', height: '44px', borderRadius: '10px', objectFit: 'cover', flexShrink: 0, background: '#f1f5f9' }} />
                    ) : (
                        <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <PackageOpen size={20} style={{ opacity: 0.4 }} />
                        </div>
                    )}
                    <div style={{ minWidth: 0 }}>
                        <p style={{ fontWeight: 600, fontSize: '14px' }}>{item.name}</p>
                        <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{!weighed ? `₹${item.price} x ${item.quantity}`
                            : itemGrams(item) > 0 ? `${formatGrams(itemGrams(item))} × ₹${item.price}/kg = ₹${lineAmount(item)}`
                            : `₹${item.price}/kg`}</p>
                    </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {!weighed && (
                        <div style={{ display: 'flex', gap: '4px' }}>
                            <button type="button" className="btn-outline" style={{ padding: '2px 8px' }} onClick={() => onChangeQty(item.key, -1)}>-</button>
                            <button type="button" className="btn-outline" style={{ padding: '2px 8px' }} onClick={() => onChangeQty(item.key, 1)}>+</button>
                        </div>
                    )}
                    <button type="button" aria-label={`Remove ${item.name}`} onClick={() => onRemove(item.key)} style={{ color: 'var(--danger)', background: 'none', border: 'none' }}><Trash2 size={16} /></button>
                </div>
            </div>

            {(weighed || byWeight) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '10px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: '4px' }}>
                        {!product?.isOffline && modeButton('Piece', !weighed, weighed && (!product || !canBePiece || packsSoldOut), () => onSellByPiece(item.key, product))}
                        {modeButton('Weight', weighed, !weighed && looseLeft <= 0, () => onSellByWeight(item.key, product))}
                    </div>
                    {weighed && (
                        <div style={{ position: 'relative', width: '120px' }}>
                            <input type="text" inputMode="decimal" placeholder="0.000" aria-label={`Weight of ${item.name} in kg`} autoFocus={!weight}
                                value={weight} onChange={e => typeWeight(e.target.value)}
                                // Enter would place the order, and people press it after typing a scale reading
                                onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
                                style={{ width: '100%', boxSizing: 'border-box', padding: '8px 28px 8px 10px', borderRadius: '10px', border: `1px solid ${problem ? 'var(--danger)' : 'var(--border-color)'}`, background: 'white', fontFamily: 'inherit', fontSize: '14px', fontWeight: 600 }} />
                            <span style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', fontSize: '12px', color: 'var(--text-muted)' }}>kg</span>
                        </div>
                    )}
                    {problem ? <span style={{ fontSize: '12px', color: 'var(--danger)' }}>{problem}</span>
                        : weighed && !weight ? <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Type the scale reading</span>
                        : !weighed && looseLeft <= 0 ? <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>No offline stock left</span>
                        : null}
                </div>
            )}
        </div>
    );
}
