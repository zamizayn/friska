import { Minus, PackageOpen, Plus } from 'lucide-react';

/**
 * One product in the manual order's grid, sold by the piece. Selling by weight is on the Counter Sale page.
 *
 * @param line  The order line for this product, if any
 */
export default function ManualOrderProductCard({ product, line, onAdd, onChangeQty, onRemove }) {
    const soldOut = product.stock != null && product.stock <= 0;
    const atMax = line && product.stock != null && line.quantity >= product.stock;

    return (
        <div style={{
            border: `2px solid ${line ? 'var(--accent)' : 'var(--border-color)'}`, borderRadius: '16px',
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
                {soldOut && (
                    <span style={{ position: 'absolute', top: '8px', left: '8px', background: '#fee2e2', color: '#991b1b', fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '999px' }}>
                        Out of stock
                    </span>
                )}
            </div>
            <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: '14px', lineHeight: 1.3 }}>{product.name}</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800 }}>₹{product.price}</span>
                    {product.mrp > product.price && <span style={{ fontSize: '12px', color: 'var(--text-muted)', textDecoration: 'line-through' }}>₹{product.mrp}</span>}
                </div>
                <div style={{ marginTop: 'auto', paddingTop: '4px' }}>
                    {line ? (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--accent-light)', borderRadius: '10px', padding: '4px' }}>
                            <button type="button" className="btn-outline" style={{ padding: '6px' }} aria-label="One less" onClick={() => line.quantity <= 1 ? onRemove(product.id) : onChangeQty(product.id, -1)}><Minus size={14} /></button>
                            <span style={{ fontWeight: 700 }}>{line.quantity}</span>
                            <button type="button" className="btn-outline" style={{ padding: '6px' }} aria-label="One more" disabled={atMax} onClick={() => onChangeQty(product.id, 1)}><Plus size={14} /></button>
                        </div>
                    ) : (
                        <button type="button" className="btn-outline" style={{ width: '100%', justifyContent: 'center' }} disabled={soldOut} onClick={() => onAdd(product)}>
                            <Plus size={14} /> Add
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
