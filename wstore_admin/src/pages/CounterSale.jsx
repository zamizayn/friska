import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle, MapPin, PackageOpen, RotateCcw, Search, ShoppingBag, Trash2 } from 'lucide-react';
import CounterCheckout from '../components/CounterCheckout';
import CounterItemPopup from '../components/CounterItemPopup';
import { API_ENDPOINTS, getHeaders } from '../apiConfig';
import { SHOW_FILTERS, gramsOnBill } from '../counterSale';
import { isWeighed, lineAmount, quantityLabel } from '../weightSale';
import './CounterSale.css';

const loadJson = async (url) => {
    const res = await fetch(url, { headers: getHeaders() });
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    return res.json();
};

const gramsLeftFor = (product, items, exceptKey) =>
    product.looseStockGrams == null ? Infinity : product.looseStockGrams - gramsOnBill(items, product.id, exceptKey);

function ProductTile({ product, items, onOpen }) {
    const lines = items.filter(i => i.id === product.id);
    const byWeight = product.pricePerKg != null;
    const gramsLeft = gramsLeftFor(product, items);
    const canSell = (byWeight && gramsLeft > 0) || (!product.isOffline && (product.stock == null || product.stock > 0));
    return (
        <button type="button" className={`counter-tile ${lines.length ? 'on-bill' : ''}`} disabled={!canSell} onClick={() => onOpen(product)}>
            <div className="counter-tile-image">
                {product.image ? <img src={product.image} alt="" loading="lazy" /> : <PackageOpen size={44} />}
                {!canSell && <span className="sold-out">Out of stock</span>}
                {lines.length > 0 && <span className="added">{lines.map(quantityLabel).join(' + ')}</span>}
            </div>
            <div className="counter-tile-text">
                <b>{product.name}</b>
                {byWeight && <strong>₹{product.pricePerKg}<small> / kg</small></strong>}
                {!product.isOffline && (byWeight ? <span>or ₹{product.price} each</span> : <strong>₹{product.price}<small> each</small></strong>)}
            </div>
        </button>
    );
}

/** Full-screen page for selling at the shop counter: branch, then products, then payment. */
export default function CounterSale() {
    const navigate = useNavigate();
    const isBranchLogin = localStorage.getItem('adminRole') === 'branch';
    const [branches, setBranches] = useState(null);
    const [branch, setBranch] = useState(isBranchLogin
        ? { id: localStorage.getItem('branchId') || '', name: localStorage.getItem('branchName') || 'Your branch' } : null);
    const [products, setProducts] = useState([]);
    const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'error', for whichever list is on screen
    const [show, setShow] = useState('both');
    const [category, setCategory] = useState('all');
    const [search, setSearch] = useState('');
    const [items, setItems] = useState([]);
    const [editing, setEditing] = useState(null); // { product, line }
    const [paying, setPaying] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState(null);
    const [done, setDone] = useState(null);
    const lineCount = useRef(0);
    const branchId = branch?.id;

    const loadBranches = useCallback(async () => {
        setStatus('loading');
        try {
            const list = await loadJson(API_ENDPOINTS.BRANCHES);
            setBranches(list);
            if (list.length === 1) setBranch(list[0]);
            else setStatus('ready');
        } catch {
            setStatus('error');
        }
    }, []);

    const loadProducts = useCallback(async () => {
        setStatus('loading');
        try {
            setProducts(await loadJson(`${API_ENDPOINTS.PRODUCTS_BASIC}?includeOffline=true&branchId=${branchId}`));
            setStatus('ready');
        } catch {
            setStatus('error');
        }
    }, [branchId]);

    useEffect(() => { if (!isBranchLogin) loadBranches(); }, [isBranchLogin, loadBranches]);
    useEffect(() => { if (branchId) loadProducts(); }, [branchId, loadProducts]);

    const subtotal = items.reduce((sum, item) => sum + lineAmount(item), 0);
    const mayClear = () => items.length === 0 || window.confirm('Clear the items on this bill?');

    const changeBranch = () => {
        if (!mayClear()) return;
        setItems([]); setProducts([]); setShow('both'); setCategory('all'); setSearch('');
        setBranch(null);
        setStatus('ready');
    };

    const openProduct = (product) => {
        // Pieces share one line, so a product sold only by the piece opens the line it already has
        const line = product.pricePerKg == null ? items.find(i => i.id === product.id) : null;
        setEditing({ product, line: line || null });
    };

    const saveLine = ({ grams, pieces }) => {
        const { product, line } = editing;
        const base = { id: product.id, name: product.name, categoryName: product.category?.name || 'Uncategorized' };
        setItems(list => {
            if (grams) {
                const weighed = { ...base, unit: 'kg', price: product.pricePerKg, quantity: grams / 1000 };
                if (line) return list.map(i => i.key === line.key ? { ...weighed, key: line.key } : i);
                return [...list, { ...weighed, key: `weight-${++lineCount.current}` }];
            }
            const key = `piece-${product.id}`;
            const existing = list.find(i => i.key === key);
            if (!existing) return [...list, { ...base, key, price: product.price, quantity: pieces }];
            const quantity = Math.min(product.stock ?? Infinity, line ? pieces : existing.quantity + pieces);
            return list.map(i => i.key === key ? { ...i, quantity } : i);
        });
        setEditing(null);
    };

    const completeSale = async (choices) => {
        setSaving(true);
        setSaveError(null);
        try {
            const res = await fetch(API_ENDPOINTS.ORDERS, {
                method: 'POST',
                headers: getHeaders(),
                body: JSON.stringify({
                    ...choices,
                    source: 'counter',
                    branchId,
                    fulfilmentType: 'pickup',
                    status: 'delivered', // the customer leaves with it
                    subtotalBeforeTax: subtotal,
                    items: items.map(({ key: _key, ...item }) => item)
                })
            });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) {
                // The bill stays on screen; refreshed products show the current prices and stock
                setSaveError(body.error || 'The sale could not be saved. Please try again.');
                loadProducts();
                return;
            }
            setDone({ id: body.id, total: body.total, paid: choices.paymentStatus === 'paid' });
            setPaying(false);
            setItems([]);
            loadProducts();
        } catch {
            setSaveError('No reply from the server. Check the Orders page before trying again, so it isn\'t saved twice.');
        } finally {
            setSaving(false);
        }
    };

    const message = status === 'loading' ? <p className="counter-message">Loading...</p>
        : status === 'error' ? (
            <div className="counter-message">
                <p>This could not be loaded. Check your connection.</p>
                <button type="button" className="counter-chip" onClick={branch ? loadProducts : loadBranches}><RotateCcw size={18} /> Try again</button>
            </div>
        ) : null;

    const categories = [...new Map(products.filter(p => p.category).map(p => [p.category.id, p.category.name]))];
    const matchesShow = SHOW_FILTERS.find(([id]) => id === show)[2];
    const query = search.trim().toLowerCase();
    const visible = products.filter(p => matchesShow(p)
        && (category === 'all' || p.category?.id === category)
        && (!query || (p.name || '').toLowerCase().includes(query)));

    return (
        <div className="counter-page">
            <header className="counter-header">
                <button type="button" className="counter-icon" aria-label="Back to orders" onClick={() => mayClear() && navigate('/admin/orders')}><ArrowLeft size={26} /></button>
                <h1>Counter Sale</h1>
                {branch && (
                    <div className="counter-branch"><MapPin size={20} /> {branch.name}
                        {!isBranchLogin && branches?.length > 1 && <button type="button" onClick={changeBranch}>Change</button>}
                    </div>
                )}
            </header>

            {!branch ? (
                <main className="counter-branches">
                    <h2>Which branch are you selling from?</h2>
                    {message || (branches?.length ? (
                        <div>
                            {branches.map(b => (
                                <button key={b.id} type="button" onClick={() => setBranch(b)}>
                                    <MapPin size={30} /><b>{b.name}</b>{b.address && <span>{b.address}</span>}
                                </button>
                            ))}
                        </div>
                    ) : <p className="counter-message">No branches yet. Add one in Branches first.</p>)}
                </main>
            ) : (
                <div className="counter-body">
                    <main className="counter-products">
                        <div className="counter-tools">
                            <div className="counter-switch">
                                {SHOW_FILTERS.map(([id, label]) => (
                                    <button key={id} type="button" aria-pressed={show === id} onClick={() => setShow(id)}>{label}</button>
                                ))}
                            </div>
                            <label className="counter-search"><Search size={22} />
                                <input type="text" placeholder="Search products" aria-label="Search products" value={search} onChange={e => setSearch(e.target.value)} />
                            </label>
                        </div>
                        {categories.length > 1 && (
                            <div className="counter-categories">
                                {[['all', 'All'], ...categories].map(([id, label]) => (
                                    <button key={id} type="button" className="counter-chip" aria-pressed={category === id} onClick={() => setCategory(id)}>{label}</button>
                                ))}
                            </div>
                        )}
                        {/* Keep showing the products while they refresh after a sale */}
                        {products.length === 0 && message ? message : visible.length === 0 ? (
                            <p className="counter-message">{products.length === 0 ? 'This branch has no products yet.' : 'No products match.'}</p>
                        ) : (
                            <div className="counter-grid">
                                {visible.map(p => <ProductTile key={p.id} product={p} items={items} onOpen={openProduct} />)}
                            </div>
                        )}
                    </main>

                    <aside className="counter-bill">
                        <h2>Bill</h2>
                        <div className="counter-lines">
                            {items.length === 0 && <div className="counter-message"><ShoppingBag size={44} /><p>Tap a product to add it</p></div>}
                            {items.map(item => {
                                const product = products.find(p => p.id === item.id);
                                return (
                                    <div key={item.key} className="counter-line">
                                        <button type="button" disabled={!product} aria-label={`Change ${item.name}`} onClick={() => setEditing({ product, line: item })}>
                                            <span><b>{item.name}</b><small>{quantityLabel(item)} × ₹{item.price}{isWeighed(item) ? '/kg' : ''}</small></span>
                                            <strong>₹{lineAmount(item)}</strong>
                                        </button>
                                        <button type="button" className="counter-icon" aria-label={`Remove ${item.name}`} onClick={() => setItems(list => list.filter(i => i.key !== item.key))}><Trash2 size={22} /></button>
                                    </div>
                                );
                            })}
                        </div>
                        <button type="button" className="counter-main" disabled={items.length === 0} onClick={() => { setSaveError(null); setPaying(true); }}>
                            <span>Take payment</span><span>₹{subtotal}</span>
                        </button>
                    </aside>
                </div>
            )}

            {editing && (
                <CounterItemPopup product={editing.product} line={editing.line} gramsLeft={gramsLeftFor(editing.product, items, editing.line?.key)}
                    onSave={saveLine} onClose={() => setEditing(null)} />
            )}
            {paying && <CounterCheckout subtotal={subtotal} saving={saving} error={saveError} onComplete={completeSale} onClose={() => setPaying(false)} />}
            {done && (
                <div className="modal-overlay active">
                    <div className="modal counter-popup counter-done" role="dialog" aria-label="Sale saved">
                        <CheckCircle size={72} />
                        <h2 className="counter-total">₹{done.total}</h2>
                        <p>Sale #{done.id} saved{done.paid ? '' : ', not paid yet'}</p>
                        <button type="button" className="counter-main" autoFocus onClick={() => setDone(null)}>New sale</button>
                    </div>
                </div>
            )}
        </div>
    );
}
