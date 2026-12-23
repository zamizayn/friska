import { Banknote, Bike, CheckCircle, ClipboardList, Clock, CreditCard, Globe, Scale, Smartphone, Tag, Wallet } from 'lucide-react';

const count = (value) => (value || 0).toLocaleString();
const rupees = (value) => `₹${(value || 0).toLocaleString()}`;

// By payment mode: Cash or Account, as shown on each order. "Online Orders" counts the Account ones, wherever they
// were placed; "Online Orders Received" below goes by where the order was placed
const PAYMENT_CARDS = [
    { key: 'cashOrders', label: 'Cash Orders', show: count, icon: Banknote, color: '#b45309', bg: '#fef3c7' },
    { key: 'accountOrders', label: 'Online Orders', show: count, icon: Smartphone, color: '#0e7490', bg: '#ecfeff' },
    { key: 'cashReceived', label: 'Cash Received', show: rupees, icon: Banknote, color: '#b45309', bg: '#fef3c7' },
    { key: 'accountReceived', label: 'Account Received', show: rupees, icon: Smartphone, color: '#0e7490', bg: '#ecfeff' },
    { key: 'deliveryCharges', label: 'Delivery Charges', show: rupees, icon: Bike, color: '#0f766e', bg: '#ccfbf1' }
];

// Collected Amount is split by where the order came from: online, manual or the counter
const ORDER_CARDS = [
    { key: 'completed', label: 'Completed Orders', show: count, icon: CheckCircle, color: '#10b981', bg: '#dcfce7' },
    { key: 'pending', label: 'Pending Orders', show: count, icon: Clock, color: '#f59e0b', bg: '#fef3c7' },
    { key: 'collected', label: 'Collected Amount', show: rupees, icon: Wallet, color: '#6366f1', bg: '#e0e7ff' },
    { key: 'collectedOnline', label: 'Online Orders Received', show: rupees, icon: Globe, color: '#1d4ed8', bg: '#eff6ff' },
    { key: 'collectedManual', label: 'Manual Orders Received', show: rupees, icon: ClipboardList, color: '#c2410c', bg: '#fff7ed' },
    { key: 'collectedCounter', label: 'Counter Sales Received', show: rupees, icon: Scale, color: '#6d28d9', bg: '#f5f3ff' },
    { key: 'pendingCollection', label: 'Pending Collection', show: rupees, icon: CreditCard, color: '#ef4444', bg: '#fee2e2' },
    { key: 'offerApplied', label: 'Offer Applied', show: rupees, icon: Tag, color: '#f97316', bg: '#ffedd5' }
];

// Four in a row, fewer when they would be narrower than 240px
const ORDER_COLUMNS = 'repeat(auto-fit, minmax(max(240px, calc((100% - 72px) / 4)), 1fr))';
const PAYMENT_COLUMNS = 'repeat(auto-fit, minmax(200px, 1fr))';

function CardRow({ cards, columns, summary, marginBottom }) {
    return (
        <div style={{ display: 'grid', gridTemplateColumns: columns, gap: '24px', marginBottom }}>
            {cards.map(({ key, label, show, icon: Icon, color, bg }) => (
                <div key={key} className="white-card" style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '24px' }}>
                    <div style={{ width: '48px', height: '48px', flexShrink: 0, background: bg, color, borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Icon size={24} />
                    </div>
                    <div>
                        <p style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>{label}</p>
                        <h2 style={{ fontSize: '24px', fontWeight: 800, marginTop: '2px' }}>{summary ? show(summary[key]) : '–'}</h2>
                    </div>
                </div>
            ))}
        </div>
    );
}

/**
 * The order totals shown on the Orders and Product Sales pages. `summary` comes from the server
 * (services/orderSummary.js); without one the cards show a dash. Cancelled orders only count when
 * the page filters for them.
 */
export default function OrderSummaryCards({ summary }) {
    return (
        <>
            <CardRow cards={PAYMENT_CARDS} columns={PAYMENT_COLUMNS} summary={summary} marginBottom="24px" />
            <CardRow cards={ORDER_CARDS} columns={ORDER_COLUMNS} summary={summary} marginBottom="32px" />
        </>
    );
}
