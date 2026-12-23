import { PackageOpen, Trash2 } from 'lucide-react';

/** One line on the manual order's customer details step */
export default function ManualOrderItemRow({ item, onChangeQty, onRemove }) {
    return (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '12px', background: 'var(--bg-app)', borderRadius: '12px', marginBottom: '8px' }}>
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
                    <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>₹{item.price} x {item.quantity}</p>
                </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ display: 'flex', gap: '4px' }}>
                    <button type="button" className="btn-outline" style={{ padding: '2px 8px' }} aria-label={`One less ${item.name}`} onClick={() => onChangeQty(item.id, -1)}>-</button>
                    <button type="button" className="btn-outline" style={{ padding: '2px 8px' }} aria-label={`One more ${item.name}`} onClick={() => onChangeQty(item.id, 1)}>+</button>
                </div>
                <button type="button" aria-label={`Remove ${item.name}`} onClick={() => onRemove(item.id)} style={{ color: 'var(--danger)', background: 'none', border: 'none' }}><Trash2 size={16} /></button>
            </div>
        </div>
    );
}
