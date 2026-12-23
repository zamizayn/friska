import { useEffect, useRef, useState } from 'react';
import { Banknote, Clock, Smartphone, X } from 'lucide-react';
import { API_ENDPOINTS, getHeaders } from '../apiConfig';
import { cleanPhone, parseAmount } from '../counterSale';

const PAYMENTS = [
    ['cash', 'Cash', Banknote, { paymentMethod: 'Cash', paymentStatus: 'paid', collectedVia: 'cash' }],
    ['online', 'UPI / Online', Smartphone, { paymentMethod: 'Online Payment', paymentStatus: 'paid', collectedVia: 'account' }],
    ['later', 'Not paid yet', Clock, { paymentMethod: 'Cash', paymentStatus: 'unpaid' }]
];

/**
 * Last step of a counter sale: how it was paid and, if the customer wants it, their phone number.
 * `onComplete` gets the order fields chosen here.
 */
export default function CounterCheckout({ subtotal, saving, error, onComplete, onClose }) {
    const [payment, setPayment] = useState('cash');
    const [discount, setDiscount] = useState('');
    const [phone, setPhone] = useState('');
    const [name, setName] = useState('');
    const [customer, setCustomer] = useState(null);
    const [matches, setMatches] = useState([]);
    const [sendWhatsapp, setSendWhatsapp] = useState(true);
    const searchId = useRef(0);

    // Suggests saved customers while the number is typed
    useEffect(() => {
        const id = ++searchId.current;
        const query = phone.trim();
        if (customer || query.length < 3) return;
        const timer = setTimeout(async () => {
            try {
                const res = await fetch(`${API_ENDPOINTS.CUSTOMERS}?search=${encodeURIComponent(query)}&limit=4&forOrder=true`, { headers: getHeaders() });
                const body = res.ok ? await res.json() : {};
                if (id === searchId.current) setMatches(body.data || []);
            } catch {
                if (id === searchId.current) setMatches([]);
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [phone, customer]);

    const typePhone = (value) => {
        setPhone(value);
        setCustomer(null);
        if (value.trim().length < 3) setMatches([]);
    };

    const pick = (found) => {
        setCustomer(found);
        setPhone(found.phone);
        setName(found.name || '');
        setMatches([]);
    };

    const hasPhone = phone.trim() !== '';
    // A saved customer keeps the number exactly as saved, so they don't become a second customer
    const customerPhone = customer ? customer.phone : cleanPhone(phone);
    const discountAmount = discount.trim() === '' || Number(discount) === 0 ? 0 : parseAmount(discount);
    const problem = discountAmount === null ? 'Enter the discount in rupees, like 20'
        : discountAmount > subtotal ? 'The discount is more than the bill'
        : hasPhone && !customerPhone ? 'Enter a 10-digit phone number, or leave it blank'
        : null;
    const total = subtotal - (problem ? 0 : discountAmount);

    const submit = (e) => {
        e.preventDefault();
        if (problem || saving) return;
        onComplete({
            ...PAYMENTS.find(([id]) => id === payment)[3],
            discountAmount,
            total,
            customerPhone: hasPhone ? customerPhone : null,
            customerName: hasPhone ? name.trim() : '',
            whatsappUpdates: hasPhone && sendWhatsapp
        });
    };

    return (
        <div className="modal-overlay active">
            <form className="modal counter-popup" role="dialog" aria-label="Payment" onSubmit={submit}>
                <div className="counter-popup-head">
                    <div><p>To collect</p><h2 className="counter-total">₹{total}</h2></div>
                    <button type="button" className="counter-icon" aria-label="Close" disabled={saving} onClick={onClose}><X size={26} /></button>
                </div>

                <div className="counter-pay">
                    {PAYMENTS.map(([id, label, Icon]) => (
                        <button key={id} type="button" aria-pressed={payment === id} onClick={() => setPayment(id)}><Icon size={26} /> {label}</button>
                    ))}
                </div>

                <div className="counter-fields">
                    <label className="counter-field">Customer phone (optional)
                        <input type="tel" autoComplete="off" placeholder="Leave blank for a walk-in" value={phone} onChange={e => typePhone(e.target.value)} />
                    </label>
                    <label className="counter-field">Discount (₹)
                        <input type="text" inputMode="decimal" autoComplete="off" placeholder="0" value={discount} onChange={e => setDiscount(e.target.value)} />
                    </label>
                </div>
                {matches.length > 0 && (
                    <div className="counter-matches">
                        {matches.map(c => <button key={c.phone} type="button" onClick={() => pick(c)}><b>{c.name || 'No name'}</b> {c.phone}</button>)}
                    </div>
                )}
                {hasPhone && (<>
                    <label className="counter-field">Customer name (optional)
                        <input type="text" autoComplete="off" value={name} onChange={e => setName(e.target.value)} />
                    </label>
                    {customer?.customerNote && <p className="counter-note"><b>Customer note:</b> {customer.customerNote}</p>}
                    <label className="counter-check">
                        <input type="checkbox" checked={!sendWhatsapp} onChange={e => setSendWhatsapp(!e.target.checked)} /> Don't send WhatsApp messages
                    </label>
                </>)}

                <p className="counter-problem" role="alert">{problem || error}</p>
                <button type="submit" className="counter-main" disabled={!!problem || saving}>{saving ? 'Saving...' : `Complete sale · ₹${total}`}</button>
            </form>
        </div>
    );
}
