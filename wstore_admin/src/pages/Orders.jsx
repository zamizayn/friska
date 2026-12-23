import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { PackageOpen, Plus, User, MapPin, IndianRupee, Copy, Check, Eye, Search, Filter, Calendar, Clock, X, CheckCircle, Wallet, CreditCard, TrendingUp, RotateCcw, Send, Bike, FileText, ShoppingBag, ArrowLeft, ArrowRight, Tag, StickyNote, Globe, ClipboardList, Store, Banknote, Smartphone } from 'lucide-react';
import Pagination from '../components/Pagination';
import CustomerNoteModal from '../components/CustomerNoteModal';
import ManualOrderItemRow from '../components/ManualOrderItemRow';
import ManualOrderProductCard from '../components/ManualOrderProductCard';
import { isWeighed, itemGrams, lineAmount, quantityLabel } from '../weightSale';
import { API_ENDPOINTS, getHeaders } from '../apiConfig';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { format } from 'date-fns';

const parseCatalogDescription = (description) => {
    if (!description) return [];
    const lines = description.split('\n');
    const items = [];
    
    for (let line of lines) {
        line = line.trim();
        if (line.startsWith('•') || line.startsWith('-') || line.startsWith('*')) {
            const cleanLine = line.substring(1).trim();
            // Matches formats like "Chocolate Milkshake x2 - ₹240" or "Item Name x 1 - 150" or "Item Name x3"
            const regex = /(.+?)\s+x\s*(\d+)(?:\s*-\s*₹?\s*([\d,]+(?:\.\d+)?))?$/i;
            const match = cleanLine.match(regex);
            if (match) {
                const name = match[1].trim();
                const quantity = parseInt(match[2], 10);
                const price = match[3] ? match[3].replace(/,/g, '') : '';
                items.push({
                    name,
                    quantity,
                    price: price ? parseFloat(price) : 0,
                    isCatalog: true
                });
            } else {
                items.push({
                    name: cleanLine,
                    quantity: 1,
                    price: 0,
                    isCatalog: true
                });
            }
        }
    }
    return items;
};

const pieceKey = (productId) => `piece-${productId}`;

// Online = placed on WhatsApp or the web catalog; Manual = made in the admin
function OrderSourceTag({ source }) {
    const manual = source === 'manual';
    return (
        <span style={{
            display: 'inline-block', marginTop: '4px', padding: '2px 8px', borderRadius: '999px',
            fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.3px',
            background: manual ? '#fff7ed' : '#eff6ff', color: manual ? '#c2410c' : '#1d4ed8',
            border: `1px solid ${manual ? '#fed7aa' : '#bfdbfe'}`
        }}>
            {manual ? 'Manual Order' : 'Online Order'}
        </span>
    );
}

const isPickup = (order) => order?.fulfilmentType === 'pickup';

// Marks a manual order the customer collects from the store
function PickupTag() {
    return (
        <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '4px', padding: '2px 8px', borderRadius: '999px',
            fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.3px', whiteSpace: 'nowrap',
            background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0'
        }}>
            <Store size={11} /> Store pickup
        </span>
    );
}

// Delivery charge shown under an order's total in the order tables.
function DeliveryFeeNote({ order }) {
    if (isPickup(order)) return null;
    const fee = order.deliveryFee;
    const amount = Number(fee) || 0;
    return (
        <div style={{ fontSize: '11px', fontWeight: 600, color: amount > 0 ? 'var(--text-muted)' : 'var(--success)' }}>
            {amount > 0 ? `incl. ₹${amount} delivery` : 'Free delivery'}
        </div>
    );
}

export default function Orders() {
    const [orders, setOrders] = useState([]);
    const [pagination, setPagination] = useState({ page: 1, totalPages: 1 });
    const [summary, setSummary] = useState({ completed: 0, pending: 0, collected: 0, pendingCollection: 0, offerApplied: 0 });
    const [copiedId, setCopiedId] = useState(null);
    const [modalOpen, setModalOpen] = useState(false);
    const [addressModalOpen, setAddressModalOpen] = useState(false);
    const [viewModalOpen, setViewModalOpen] = useState(false);
    const [selectedAddress, setSelectedAddress] = useState('');
    const [selectedRawAddress, setSelectedRawAddress] = useState('');
    const [viewingOrder, setViewingOrder] = useState(null);
    // The order whose customer's note is being added or edited
    const [noteOrder, setNoteOrder] = useState(null);
    const [customerHistoryOpen, setCustomerHistoryOpen] = useState(false);
    const [customerHistory, setCustomerHistory] = useState([]);
    const [customerHistoryPhone, setCustomerHistoryPhone] = useState('');
    const [customerHistoryName, setCustomerHistoryName] = useState('');
    const [customerHistoryPagination, setCustomerHistoryPagination] = useState({ page: 1, totalPages: 1 });
    const [cancelModalOpen, setCancelModalOpen] = useState(false);
    const [cancellationReason, setCancellationReason] = useState('');
    const [orderToCancel, setOrderToCancel] = useState(null);
    const [paymentModalOpen, setPaymentModalOpen] = useState(false);
    const [orderToMarkPaid, setOrderToMarkPaid] = useState(null);
    const [paymentModalMode, setPaymentModalMode] = useState('mark-paid');
    const [customerSearchResults, setCustomerSearchResults] = useState([]);
    const [customerSearchOpen, setCustomerSearchOpen] = useState(false);
    const searchTimeoutRef = useRef(null);
    const weighingCount = useRef(0);
    const [placingOrder, setPlacingOrder] = useState(false);
    const role = localStorage.getItem('adminRole');
    const [branches, setBranches] = useState([]);
    const defaultBranchId = role === 'branch'
        ? localStorage.getItem('branchId') || ''
        : localStorage.getItem('selectedBranchId') || '';
    const [products, setProducts] = useState([]);
    // Manual order popups: 0 = choose the branch (superadmin / multi-branch tenant only), 1 = pick products
    // from a catalog grid, 2 = customer details + selected items
    const [orderStep, setOrderStep] = useState(1);
    const [branchChoice, setBranchChoice] = useState('');
    const [productsLoading, setProductsLoading] = useState(false);
    const [productSearch, setProductSearch] = useState('');
    const [productCategory, setProductCategory] = useState('all');
    // Delivery fee on the manual order: blank input = the branch's automatic fee, a number overrides it
    const [deliveryQuote, setDeliveryQuote] = useState(null);
    const [deliveryFeeInput, setDeliveryFeeInput] = useState('');
    // The saved note about the customer picked in the manual order
    const [manualNote, setManualNote] = useState(null);
    const [customerAddresses, setCustomerAddresses] = useState([]);
    const [selectedAddressId, setSelectedAddressId] = useState(null);
    const [showAddAddress, setShowAddAddress] = useState(false);
    const [newAddressText, setNewAddressText] = useState('');
    const [formData, setFormData] = useState({
        customerPhone: '',
        customerName: '',
        address: '',
        formattedAddress: '',
        items: [],
        status: 'pending',
        paymentMethod: 'Cash on Delivery',
        discountAmount: '',
        fulfilmentType: 'delivery',
        whatsappUpdates: true,
        branchId: defaultBranchId
    });

    const today = format(new Date(), 'yyyy-MM-dd');
    const initialFilters = {
        status: '',
        search: '',
        startDate: today,
        endDate: today
    };
    const [filters, setFilters] = useState(initialFilters);
    const [deliveryBoys, setDeliveryBoys] = useState([]);
    const [selectedDeliveryBoyId, setSelectedDeliveryBoyId] = useState('');
    const navigate = useNavigate();

    const fetchOrders = async (page = 1) => {
        const branchId = localStorage.getItem('selectedBranchId') || '';
        let url = `${API_ENDPOINTS.ORDERS}?page=${page}&limit=10&branchId=${branchId}`;

        if (filters.status) url += `&status=${filters.status}`;
        if (filters.search) url += `&search=${filters.search}`;
        if (filters.startDate) url += `&startDate=${filters.startDate}`;
        if (filters.endDate) url += `&endDate=${filters.endDate}`;

        const res = await fetch(url, {
            headers: getHeaders()
        });
        if (res.status === 401) return navigate('/login');
        const result = await res.json();
        setOrders(result.data || []);
        setPagination({ page: result.page, totalPages: result.totalPages });
        if (result.summary) setSummary(result.summary);
    };

    // Products for the branch the manual order is being placed for
    const fetchProducts = async (branchId) => {
        setProductsLoading(true);
        try {
            const res = await fetch(`${API_ENDPOINTS.PRODUCTS_BASIC}?includeOffline=true&branchId=${branchId || ''}`, { headers: getHeaders() });
            const result = res.ok ? await res.json() : [];
            setProducts(Array.isArray(result) ? result : []);
        } catch {
            setProducts([]);
        } finally {
            setProductsLoading(false);
        }
    };

    const fetchDeliveryBoys = async () => {
        try {
            const res = await fetch(API_ENDPOINTS.DELIVERY_BOYS, { headers: getHeaders() });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                console.error('[DeliveryBoys] Failed to fetch:', res.status, err.error || res.statusText);
                return;
            }
            const data = await res.json();
            setDeliveryBoys(data);
        } catch (e) {
            console.error('[DeliveryBoys] Fetch error:', e.message);
        }
    };

    useEffect(() => {
        fetchOrders();
        fetchDeliveryBoys();
    }, [filters]);

    useEffect(() => {
        if (role === 'superadmin' || role === 'tenant') {
            fetch(API_ENDPOINTS.BRANCHES, { headers: getHeaders() })
                .then(res => res.json())
                .then(data => setBranches(data))
                .catch(() => {});
        }
    }, [role]);

    const handlePageChange = (newPage) => {
        fetchOrders(newPage);
    };

    // Saves through the order, so the note lands with the business that order belongs to. Throws on
    // failure so the note modal can show the error and keep the text.
    const saveCustomerNote = async (text) => {
        const res = await fetch(`${API_ENDPOINTS.ORDERS}/${noteOrder.id}/customer-note`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify({ note: text })
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Failed to save the note');
        // One note per customer per business: refresh it on every order of theirs on this page
        const sameCustomer = (o) => o.customerPhone === noteOrder.customerPhone && o.branch?.tenantId === noteOrder.branch?.tenantId;
        setOrders(list => list.map(o => sameCustomer(o) ? { ...o, customerNote: body.customerNote } : o));
        setViewingOrder(v => v && sameCustomer(v) ? { ...v, customerNote: body.customerNote } : v);
        setNoteOrder(null);
    };

    const fetchCustomerOrders = async (order, page = 1) => {
        try {
            const res = await fetch(`${API_ENDPOINTS.CUSTOMERS}/${order.customerPhone}/orders?page=${page}&limit=10`, {
                headers: getHeaders()
            });
            if (res.status === 401) return navigate('/login');
            const result = await res.json();
            setCustomerHistory(result.data || []);
            setCustomerHistoryPagination({ page: result.page, totalPages: result.totalPages });
            setCustomerHistoryName(order.customer?.name || 'Guest Customer');
            setCustomerHistoryPhone(order.customerPhone);
            setCustomerHistoryOpen(true);
        } catch (e) {
            console.error('Failed to fetch customer orders:', e);
        }
    };

    const handleExportPdf = async () => {
        const branchId = localStorage.getItem('selectedBranchId') || '';
        let url = `${API_ENDPOINTS.ORDERS}/export/pdf?branchId=${branchId}`;
        if (filters.status) url += `&status=${filters.status}`;
        if (filters.search) url += `&search=${filters.search}`;
        if (filters.startDate) url += `&startDate=${filters.startDate}`;
        if (filters.endDate) url += `&endDate=${filters.endDate}`;

        try {
            const res = await fetch(url, { headers: getHeaders() });
            if (res.status === 401) return navigate('/login');
            const blob = await res.blob();
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = `orders_report_${filters.startDate || 'all'}_${filters.endDate || 'all'}.pdf`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(blobUrl);
        } catch (e) {
            console.error('PDF export failed:', e);
        }
    };

    const clearFilters = () => {
        setFilters(initialFilters);
    };

    const updateStatus = async (id, newStatus) => {
        if (newStatus === 'cancelled') {
            setOrderToCancel(id);
            setCancelModalOpen(true);
            return;
        }

        await fetch(`${API_ENDPOINTS.ORDERS}/${id}/status`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify({ status: newStatus })
        });
        fetchOrders(pagination.page);
    };

    const updatePaymentStatus = async (id, newPaymentStatus) => {
        if (newPaymentStatus === 'paid') {
            setOrderToMarkPaid(id);
            setPaymentModalMode('mark-paid');
            setPaymentModalOpen(true);
            return;
        }

        await fetch(`${API_ENDPOINTS.ORDERS}/${id}/payment-status`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify({ paymentStatus: newPaymentStatus })
        });
        fetchOrders(pagination.page);
        if (viewingOrder && viewingOrder.id === id) {
            setViewingOrder({ ...viewingOrder, paymentStatus: newPaymentStatus });
        }
    };

    const confirmPaid = async (collectedVia) => {
        await fetch(`${API_ENDPOINTS.ORDERS}/${orderToMarkPaid}/payment-status`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify({ paymentStatus: 'paid', collectedVia })
        });
        setPaymentModalOpen(false);
        setOrderToMarkPaid(null);
        fetchOrders(pagination.page);
        if (viewingOrder && viewingOrder.id === orderToMarkPaid) {
            setViewingOrder({ ...viewingOrder, paymentStatus: 'paid', collectedVia });
        }
    };

    const openPaymentViaEditor = (id) => {
        setOrderToMarkPaid(id);
        setPaymentModalMode('update-via');
        setPaymentModalOpen(true);
    };

    const handlePhoneSearch = (phone) => {
        setManualNote(null);
        setFormData({ ...formData, customerPhone: phone, customerName: '' });

        if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);

        if (phone.length >= 3) {
            searchTimeoutRef.current = setTimeout(async () => {
                try {
                    const res = await fetch(`${API_ENDPOINTS.CUSTOMERS}?search=${encodeURIComponent(phone)}&limit=5&forOrder=true`, { headers: getHeaders() });
                    const data = await res.json();
                    setCustomerSearchResults(data.data || []);
                    setCustomerSearchOpen(true);
                } catch {
                    setCustomerSearchResults([]);
                    setCustomerSearchOpen(false);
                }
            }, 300);
        } else {
            setCustomerSearchResults([]);
            setCustomerSearchOpen(false);
        }
    };

    const selectCustomer = (customer) => {
        setManualNote(customer.customerNote || null);
        setFormData({ ...formData, customerPhone: customer.phone, customerName: customer.name, address: '', formattedAddress: '', deliveryLatitude: null, deliveryLongitude: null });
        setCustomerSearchOpen(false);
        setSelectedAddressId(null);
        setShowAddAddress(false);
        setNewAddressText('');
        fetch(`${API_ENDPOINTS.CUSTOMERS}/${customer.phone}/addresses`, { headers: getHeaders() })
            .then(res => res.json())
            .then(data => {
                setCustomerAddresses(data || []);
                if (data && data.length > 0) {
                    setSelectedAddressId(data[0].id);
                    setFormData(prev => ({ ...prev, address: data[0].address, formattedAddress: data[0].formattedAddress || data[0].address, deliveryLatitude: data[0].latitude ?? null, deliveryLongitude: data[0].longitude ?? null }));
                }
            })
            .catch(() => setCustomerAddresses([]));
    };

    const confirmCancellation = async () => {
        if (!cancellationReason) return alert('Please enter a reason');

        await fetch(`${API_ENDPOINTS.ORDERS}/${orderToCancel}/status`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify({ status: 'cancelled', cancellationReason })
        });

        setCancelModalOpen(false);
        setCancellationReason('');
        setOrderToCancel(null);
        fetchOrders(pagination.page);
    };

    // Lines are found by key: a product can be on the order once by the piece and several times by weight
    const pieceLine = (prod) => ({
        key: pieceKey(prod.id),
        id: prod.id,
        name: prod.name,
        price: prod.price,
        quantity: 1,
        categoryName: prod.category?.name || 'Uncategorized',
        image: prod.image || null,
        stock: prod.stock ?? null
    });

    const weighedLine = (prod, grams) => {
        weighingCount.current += 1;
        return {
            key: `weight-${weighingCount.current}`,
            id: prod.id,
            name: prod.name,
            unit: 'kg',
            price: prod.pricePerKg,
            quantity: grams / 1000,
            categoryName: prod.category?.name || 'Uncategorized',
            image: prod.image || null
        };
    };

    const addItem = (productId) => {
        const prod = products.find(p => p.id === productId);
        if (!prod || (prod.stock != null && prod.stock <= 0)) return;
        setFormData(prev => ({ ...prev, items: [...prev.items, pieceLine(prod)] }));
    };

    // Each weighing is its own line, so the invoice matches the scale readings
    const addWeighing = (prod, grams) => {
        const line = weighedLine(prod, grams);
        setFormData(prev => ({ ...prev, items: [...prev.items, line] }));
    };

    const replaceLine = (key, line) => {
        setFormData(prev => ({ ...prev, items: prev.items.map(item => item.key === key ? line : item) }));
    };

    // Switching a line on the customer details step. The weight starts empty (0) and must be typed there.
    const sellByWeight = (key, prod) => replaceLine(key, weighedLine(prod, 0));
    const sellByPiece = (key, prod) => replaceLine(key, pieceLine(prod));

    const setLineWeight = (key, grams) => {
        setFormData(prev => ({ ...prev, items: prev.items.map(item => item.key === key ? { ...item, quantity: grams / 1000 } : item) }));
    };

    const updateQty = (key, delta) => {
        setFormData(prev => ({
            ...prev,
            items: prev.items.map(item => {
                if (item.key !== key) return item;
                const max = item.stock != null ? item.stock : Infinity;
                return { ...item, quantity: Math.min(max, Math.max(1, item.quantity + delta)) };
            })
        }));
    };

    const removeItem = (key) => {
        setFormData(prev => ({ ...prev, items: prev.items.filter(item => item.key !== key) }));
    };

    const calculateTotal = () => formData.items.reduce((sum, item) => sum + lineAmount(item), 0);

    const canPickBranch = role === 'superadmin' || role === 'tenant';
    // Shown unless there is exactly one branch to use (or it is a branch login, which has its own)
    const branchStepShown = canPickBranch && branches.length !== 1;
    const orderBranch = branches.find(b => String(b.id) === String(formData.branchId));
    const productsStepNo = branchStepShown ? 2 : 1;
    const detailsStepNo = branchStepShown ? 3 : 2;
    const totalSteps = branchStepShown ? 3 : 2;

    const blankOrder = (branchId) => ({ customerPhone: '', customerName: '', address: '', formattedAddress: '', items: [], status: 'pending', paymentMethod: 'Cash on Delivery', discountAmount: '', fulfilmentType: 'delivery', whatsappUpdates: true, branchId });

    // Opens the manual order. The branch step is skipped when there is nothing to choose:
    // a branch login, or a tenant with a single branch, goes straight to the products.
    const openManualOrder = () => {
        let branchId = defaultBranchId;
        if (canPickBranch && branches.length === 1) branchId = String(branches[0].id);
        if (branchStepShown && !branches.some(b => String(b.id) === String(branchId))) branchId = '';

        setFormData(blankOrder(branchStepShown ? '' : branchId));
        setBranchChoice(branchStepShown ? branchId : '');
        setCustomerAddresses([]); setSelectedAddressId(null); setShowAddAddress(false); setNewAddressText('');
        setProductSearch(''); setProductCategory('all'); setDeliveryFeeInput(''); setDeliveryQuote(null); setManualNote(null);
        setProducts([]);
        if (branchStepShown) {
            setOrderStep(0);
        } else {
            setOrderStep(1);
            fetchProducts(branchId);
        }
        setModalOpen(true);
    };

    // Continue from the branch step: load that branch's products. Switching branch drops the selected
    // products, since they belong to the previous branch.
    const confirmBranch = () => {
        if (!branchChoice) return;
        const changed = String(formData.branchId) !== String(branchChoice);
        setFormData(prev => ({ ...prev, branchId: branchChoice, items: changed ? [] : prev.items }));
        if (changed || products.length === 0) {
            setProducts([]);
            setProductSearch('');
            setProductCategory('all');
            fetchProducts(branchChoice);
        }
        setOrderStep(1);
    };

    // Live delivery fee quote for step 2 (branch rules, order amount after discount, address location)
    const pickup = isPickup(formData);
    const afterDiscount = Math.max(0, calculateTotal() - (parseFloat(formData.discountAmount) || 0));
    useEffect(() => {
        if (!modalOpen || orderStep !== 2 || pickup) return;
        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                const res = await fetch(`${API_ENDPOINTS.ORDERS}/delivery-fee-quote`, {
                    method: 'POST',
                    headers: getHeaders(),
                    body: JSON.stringify({
                        branchId: formData.branchId || null,
                        subtotal: afterDiscount,
                        lat: formData.deliveryLatitude ?? null,
                        lng: formData.deliveryLongitude ?? null
                    })
                });
                const quote = res.ok ? await res.json() : null;
                if (!cancelled) setDeliveryQuote(quote);
            } catch {
                if (!cancelled) setDeliveryQuote(null);
            }
        }, 300);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [modalOpen, orderStep, pickup, formData.branchId, afterDiscount, formData.deliveryLatitude, formData.deliveryLongitude]);

    const autoDeliveryFee = deliveryQuote?.fee ?? 0;
    const deliveryFee = pickup ? 0 : deliveryFeeInput === '' ? autoDeliveryFee : (parseFloat(deliveryFeeInput) || 0);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (placingOrder) return;
        if (formData.items.length === 0) return alert('Please add at least one product');
        const unweighed = formData.items.find(i => isWeighed(i) && !itemGrams(i));
        if (unweighed) return alert(`Type the weight of ${unweighed.name} in kg, like 1.340`);

        const subtotal = calculateTotal();
        const discountAmount = parseFloat(formData.discountAmount) || 0;
        const total = Math.max(0, subtotal - discountAmount);
        setPlacingOrder(true);
        try {
            const res = await fetch(API_ENDPOINTS.ORDERS, {
                method: 'POST',
                headers: getHeaders(),
                body: JSON.stringify({
                    ...formData,
                    // key, image and stock are only used by the product picker
                    items: formData.items.map(({ key: _key, image: _image, stock: _stock, ...item }) => item),
                    discountAmount, subtotalBeforeTax: subtotal, total,
                    // blank = let the server apply the branch's automatic fee
                    deliveryFee: pickup || deliveryFeeInput === '' ? undefined : (parseFloat(deliveryFeeInput) || 0)
                })
            });
            if (!res.ok) {
                // The order is kept on screen; refreshed products show the current prices and stock
                const err = await res.json().catch(() => ({}));
                fetchProducts(formData.branchId);
                return alert(err.error || 'The order could not be placed. Please try again.');
            }
        } catch {
            return alert('The order could not be placed. Check your connection, then check the orders list before trying again.');
        } finally {
            setPlacingOrder(false);
        }

        setModalOpen(false);
        setOrderStep(1);
        setDeliveryFeeInput('');
        setDeliveryQuote(null);
        setFormData(blankOrder(defaultBranchId));
        setCustomerAddresses([]);
        setSelectedAddressId(null);
        setShowAddAddress(false);
        setNewAddressText('');
        fetchOrders();
    };

    const handleAssignDeliveryBoy = async () => {
        if (!viewingOrder || !selectedDeliveryBoyId) return;
        try {
            const res = await fetch(`${API_ENDPOINTS.ORDERS}/${viewingOrder.id}/assign-delivery`, {
                method: 'PUT',
                headers: getHeaders(),
                body: JSON.stringify({ deliveryBoyId: parseInt(selectedDeliveryBoyId) })
            });
            if (res.ok) {
                setViewingOrder(prev => ({ ...prev, deliveryBoyId: parseInt(selectedDeliveryBoyId) }));
                setSelectedDeliveryBoyId('');
                fetchOrders();
                fetchDeliveryBoys();
            } else {
                const err = await res.json().catch(() => ({}));
                alert(err.error || `Assignment failed (${res.status})`);
            }
        } catch (e) {
            alert('Failed to assign delivery boy');
        }
    };

    const handleForwardToDelivery = (order) => {
        const orderId = order.id;
        const customerName = order.customer?.name || order.customerName || 'N/A';
        const customerPhone = order.customerPhone;
        const address = order.formattedAddress || order.address;
        const mapLink = order.address?.startsWith('http') ? order.address : '';
        const paymentMethod = order.paymentMethod || 'COD';
        
        const paymentStatus = String(order.paymentStatus || '').toLowerCase();
        const amountToCollect = paymentStatus !== 'paid' ? (order.total || 0) : 0;

        let itemsList = '';
        if (order.items && order.items.length > 0) {
            const list = [];
            order.items.forEach(item => {
                if (item.isCatalog && item.description) {
                    const parsed = parseCatalogDescription(item.description);
                    if (parsed.length > 0) {
                        parsed.forEach(p => {
                            list.push(`- ${p.name} (x${p.quantity})`);
                        });
                    } else {
                        list.push(`- ${item.name} (x${item.quantity})`);
                    }
                } else {
                    list.push(`- ${item.name} (${isWeighed(item) ? '' : 'x'}${quantityLabel(item)})`);
                }
            });
            itemsList = '\n\n*Items:*\n' + list.join('\n');
        }

        const text = `🚚 *New Delivery Assignment*\n\n*Order ID:* #${orderId}\n*Customer:* ${customerName}\n*Phone:* ${customerPhone}\n*Address:* ${address}${mapLink ? `\n*Map Link:* ${mapLink}` : ''}${itemsList}\n\n*Payment Mode:* ${paymentMethod}\n*To Collect:* ₹${amountToCollect}\n\n*Please deliver as soon as possible!* 🛵`;

        const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
        window.open(waUrl, '_blank');
    };

    const copyToClipboard = (text, id) => {
        const url = text.includes('map: ') ? text.split('map: ')[1].split(' |')[0] : text;
        navigator.clipboard.writeText(url);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    };

    return (
        <div className="dashboard-content">
            <header className="top-header">
                <div>
                    <h1>Orders Log</h1>
                    <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginTop: '4px' }}>Track and manage your store's transactions</p>
                </div>
                <div style={{ display: 'flex', gap: '12px' }}>
                    <button className="btn-outline" onClick={handleExportPdf}>
                        <FileText size={18} /> Export PDF
                    </button>
                    <button className="btn-primary" onClick={openManualOrder}>
                        <Plus size={18} /> Manual Order
                    </button>
                </div>
            </header>

            {/* Summary Stats Cards */}
            {/* Orders and money received by payment method. Same figures as the PDF export; cancelled orders only count when filtered for. */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '24px', marginBottom: '24px' }}>
                {[
                    { label: 'Cash on Delivery Orders', value: summary.codOrders || 0, icon: Banknote, color: '#b45309', bg: '#fef3c7' },
                    { label: 'Online Payment Orders', value: summary.onlinePaymentOrders || 0, icon: Smartphone, color: '#0e7490', bg: '#ecfeff' },
                    { label: 'Cash on Delivery Received', value: `₹${(summary.codReceived || 0).toLocaleString()}`, icon: Banknote, color: '#b45309', bg: '#fef3c7' },
                    { label: 'Online Payment Received', value: `₹${(summary.onlinePaymentReceived || 0).toLocaleString()}`, icon: Smartphone, color: '#0e7490', bg: '#ecfeff' }
                ].map(({ label, value, icon: Icon, color, bg }) => (
                    <div key={label} className="white-card" style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '24px' }}>
                        <div style={{ width: '48px', height: '48px', flexShrink: 0, background: bg, color, borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Icon size={24} />
                        </div>
                        <div>
                            <p style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>{label}</p>
                            <h2 style={{ fontSize: '24px', fontWeight: 800, marginTop: '2px' }}>{value}</h2>
                        </div>
                    </div>
                ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '24px', marginBottom: '32px' }}>
                <div className="white-card" style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '24px' }}>
                    <div style={{ width: '48px', height: '48px', background: '#dcfce7', color: '#10b981', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <CheckCircle size={24} />
                    </div>
                    <div>
                        <p style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>Completed Orders</p>
                        <h2 style={{ fontSize: '24px', fontWeight: 800, marginTop: '2px' }}>{summary.completed}</h2>
                    </div>
                </div>

                <div className="white-card" style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '24px' }}>
                    <div style={{ width: '48px', height: '48px', background: '#fef3c7', color: '#f59e0b', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Clock size={24} />
                    </div>
                    <div>
                        <p style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>Pending Orders</p>
                        <h2 style={{ fontSize: '24px', fontWeight: 800, marginTop: '2px' }}>{summary.pending}</h2>
                    </div>
                </div>

                <div className="white-card" style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '24px' }}>
                    <div style={{ width: '48px', height: '48px', background: '#e0e7ff', color: '#6366f1', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Wallet size={24} />
                    </div>
                    <div>
                        <p style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>Collected Amount</p>
                        <h2 style={{ fontSize: '24px', fontWeight: 800, marginTop: '2px' }}>₹{summary.collected.toLocaleString()}</h2>
                    </div>
                </div>

                {/* Collected Amount split by where the order came from */}
                <div className="white-card" style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '24px' }}>
                    <div style={{ width: '48px', height: '48px', background: '#eff6ff', color: '#1d4ed8', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Globe size={24} />
                    </div>
                    <div>
                        <p style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>Online Orders Received</p>
                        <h2 style={{ fontSize: '24px', fontWeight: 800, marginTop: '2px' }}>₹{(summary.collectedOnline || 0).toLocaleString()}</h2>
                    </div>
                </div>

                <div className="white-card" style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '24px' }}>
                    <div style={{ width: '48px', height: '48px', background: '#fff7ed', color: '#c2410c', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <ClipboardList size={24} />
                    </div>
                    <div>
                        <p style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>Manual Orders Received</p>
                        <h2 style={{ fontSize: '24px', fontWeight: 800, marginTop: '2px' }}>₹{(summary.collectedManual || 0).toLocaleString()}</h2>
                    </div>
                </div>

                <div className="white-card" style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '24px' }}>
                    <div style={{ width: '48px', height: '48px', background: '#fee2e2', color: '#ef4444', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <CreditCard size={24} />
                    </div>
                    <div>
                        <p style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>Pending Collection</p>
                        <h2 style={{ fontSize: '24px', fontWeight: 800, marginTop: '2px' }}>₹{summary.pendingCollection.toLocaleString()}</h2>
                    </div>
                </div>

                <div className="white-card" style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '24px' }}>
                    <div style={{ width: '48px', height: '48px', background: '#ffedd5', color: '#f97316', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Tag size={24} />
                    </div>
                    <div>
                        <p style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>Offer Applied</p>
                        <h2 style={{ fontSize: '24px', fontWeight: 800, marginTop: '2px' }}>₹{(summary.offerApplied || 0).toLocaleString()}</h2>
                    </div>
                </div>
            </div>

            <div className="white-card" style={{ marginBottom: '32px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '20px', alignItems: 'flex-end' }}>
                    <div className="input-group" style={{ marginBottom: 0 }}>
                        <label>Status</label>
                        <select value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value })}>
                            <option value="">All Statuses</option>
                            <option value="pending">Pending</option>
                            <option value="shipped">Shipped</option>
                            <option value="delivered">Delivered</option>
                            <option value="cancelled">Cancelled</option>
                        </select>
                    </div>
                    <div className="input-group" style={{ marginBottom: 0 }}>
                        <label>Search</label>
                        <div className="input-with-icon">
                            <Search size={16} className="field-icon" />
                            <input type="text" placeholder="Phone or Order #" value={filters.search} onChange={e => setFilters({ ...filters, search: e.target.value })} />
                        </div>
                    </div>
                    <div className="input-group" style={{ marginBottom: 0 }}>
                        <label>From Date</label>
                        <div className="input-with-icon">
                            <Calendar size={16} className="field-icon" />
                            <DatePicker
                                selected={filters.startDate ? new Date(filters.startDate) : null}
                                onChange={date => setFilters({ ...filters, startDate: date ? format(date, 'yyyy-MM-dd') : '' })}
                                placeholderText="Start Date"
                                className="custom-datepicker"
                                dateFormat="yyyy-MM-dd"
                                isClearable
                            />
                        </div>
                    </div>
                    <div className="input-group" style={{ marginBottom: 0 }}>
                        <label>To Date</label>
                        <div className="input-with-icon">
                            <Calendar size={16} className="field-icon" />
                            <DatePicker
                                selected={filters.endDate ? new Date(filters.endDate) : null}
                                onChange={date => setFilters({ ...filters, endDate: date ? format(date, 'yyyy-MM-dd') : '' })}
                                placeholderText="End Date"
                                className="custom-datepicker"
                                dateFormat="yyyy-MM-dd"
                                isClearable
                            />
                        </div>
                    </div>
                    <div>
                        <button className="btn-outline" style={{ width: '100%', height: '45px', justifyContent: 'center', color: 'var(--danger)', borderColor: 'var(--danger)', opacity: filters.status || filters.search || filters.startDate || filters.endDate ? 1 : 0.5 }} onClick={clearFilters} disabled={!(filters.status || filters.search || filters.startDate || filters.endDate)}>
                            <RotateCcw size={16} /> Reset
                        </button>
                    </div>
                </div>
            </div>

            <div className="white-card">
                <table className="modern-table">
                    <thead>
                        <tr>
                            <th>Order</th>
                            <th>Customer</th>
                            <th>Items</th>
                            <th>Total</th>
                            <th>Status</th>
                            <th>Delivery Boy</th>
                            <th>Payment</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {orders.map(order => (
                            <tr key={order.id}>
                                <td>
                                    <div style={{ fontWeight: 700 }}>#{order.id}</div>
                                    <OrderSourceTag source={order.source} />
                                    {isPickup(order) && <div><PickupTag /></div>}
                                </td>
                                <td>
                                    <div style={{ fontWeight: 700, fontSize: '15px' }}>
                                        {order.customer?.name || 'Guest Customer'}
                                        {order.isNewCustomer && (
                                            <span style={{
                                                backgroundColor: '#22c55e',
                                                color: 'white',
                                                fontSize: '10px',
                                                fontWeight: 600,
                                                padding: '2px 6px',
                                                borderRadius: '4px',
                                                marginLeft: '8px',
                                                verticalAlign: 'middle'
                                            }}>New</span>
                                        )}
                                    </div>
                                    <div style={{ fontSize: '13px', color: 'var(--text-main)', marginTop: '2px' }}>{order.customerPhone}</div>
                                    {order.customerNote && (
                                        <div title={order.customerNote} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', maxWidth: '200px', padding: '3px 8px', borderRadius: '8px', background: '#fef9c3', color: '#854d0e', fontSize: '11px', fontWeight: 600 }}>
                                            <StickyNote size={12} style={{ flexShrink: 0 }} />
                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{order.customerNote}</span>
                                        </div>
                                    )}
                                    {(order.formattedAddress || order.address) && (
                                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={order.formattedAddress || order.address}>
                                            📍 {order.formattedAddress || order.address}
                                        </div>
                                    )}
                                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                                        <Calendar size={10} style={{ marginRight: '4px' }} />
                                        {format(new Date(order.createdAt), 'dd MMM yyyy')}
                                        <Clock size={10} style={{ marginLeft: '8px', marginRight: '4px' }} />
                                        {format(new Date(order.createdAt), 'hh:mm a')}
                                    </div>
                                </td>
                                <td>
                                    {order.items?.some(item => item.isCatalog) ? (
                                        (() => {
                                            const catalogItem = order.items.find(item => item.isCatalog);
                                            const parsed = parseCatalogDescription(catalogItem?.description);
                                            return parsed.length || 1;
                                        })()
                                    ) : (
                                        order.items?.length || 0
                                    )} items
                                </td>
                                <td>
                                    <div style={{ fontWeight: 700 }}>₹{order.total}</div>
                                    <DeliveryFeeNote order={order} />
                                </td>
                                <td>
                                    <select
                                        className={`status-pill ${order.status === 'delivered' ? 'success' : order.status === 'pending' ? 'warning' : order.status === 'cancelled' ? 'danger' : 'info'}`}
                                        value={order.status}
                                        onChange={(e) => updateStatus(order.id, e.target.value)}
                                        style={{ border: 'none', appearance: 'none', cursor: 'pointer', textAlign: 'center' }}
                                    >
                                        <option value="pending">Pending</option>
                                        <option value="shipped">Shipped</option>
                                        <option value="delivered">Delivered</option>
                                        <option value="cancelled">Cancelled</option>
                                    </select>
                                </td>
                                <td>
                                    {order.deliveryBoy ? (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <Bike size={14} />
                                            <div>
                                                <div style={{ fontSize: '13px', fontWeight: 600 }}>{order.deliveryBoy.name}</div>
                                                <span className={`status-pill ${order.deliveryBoy.status === 'active' ? 'success' : 'danger'}`} style={{ fontSize: '10px', padding: '2px 6px' }}>
                                                    {order.deliveryBoy.status}
                                                </span>
                                            </div>
                                        </div>
                                    ) : (
                                        <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>—</span>
                                    )}
                                </td>
                                <td>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                        <div style={{ fontSize: '13px', fontWeight: 600 }}>{order.paymentMethod || 'COD'}</div>
                                        <select
                                            className={`status-pill ${order.paymentStatus === 'paid' ? 'success' : 'warning'}`}
                                            value={order.paymentStatus || 'unpaid'}
                                            onChange={(e) => updatePaymentStatus(order.id, e.target.value)}
                                            style={{ border: 'none', appearance: 'none', cursor: 'pointer', textAlign: 'center', fontSize: '12px', padding: '4px 8px' }}
                                        >
                                            <option value="unpaid">Unpaid</option>
                                            <option value="paid">Paid</option>
                                        </select>
                                        {order.paymentStatus === 'paid' && (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                {order.collectedVia ? (
                                                    <>
                                                        <span style={{ fontSize: '10px', fontWeight: 600, color: '#16a34a', background: 'rgba(22,163,74,0.1)', padding: '1px 6px', borderRadius: '4px', textTransform: 'capitalize' }}>
                                                            {order.collectedVia}
                                                        </span>
                                                        <button onClick={() => openPaymentViaEditor(order.id)} style={{ fontSize: '11px', color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, lineHeight: 1 }} title="Change mode">✎</button>
                                                    </>
                                                ) : (
                                                    <button onClick={() => openPaymentViaEditor(order.id)} style={{ fontSize: '9px', color: 'var(--accent)', background: 'none', border: '1px dashed var(--accent)', borderRadius: '4px', padding: '1px 6px', cursor: 'pointer' }}>
                                                        + Mode
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                        {order.paymentTransactionId && (
                                            <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                                                ID: {order.paymentTransactionId}
                                            </div>
                                        )}
                                    </div>
                                </td>
                                <td>
                                    <div style={{ display: 'flex', gap: '8px' }}>
                                        <button className="btn-outline" style={{ padding: '6px' }} onClick={() => { setViewingOrder(order); setViewModalOpen(true); }}>
                                            <Eye size={16} />
                                        </button>
                                        <button className="btn-outline" style={{ padding: '6px' }} onClick={() => fetchCustomerOrders(order)} title="View past orders">
                                            <ShoppingBag size={16} />
                                        </button>
                                        <button className="btn-outline" style={{ padding: '6px', ...(order.customerNote ? { background: '#fef9c3', color: '#854d0e' } : {}) }} onClick={() => setNoteOrder(order)} title={order.customerNote ? 'Edit customer note' : 'Add customer note'}>
                                            <StickyNote size={16} />
                                        </button>
                                        {!isPickup(order) && (
                                            <button className="btn-outline" style={{ padding: '6px' }} onClick={() => {
                                                setSelectedAddress(order.formattedAddress || order.address);
                                                setSelectedRawAddress(order.address);
                                                setAddressModalOpen(true);
                                            }}>
                                                <MapPin size={16} />
                                            </button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {orders.length === 0 && (
                    <div style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>
                        <PackageOpen size={48} style={{ opacity: 0.2, marginBottom: '16px' }} />
                        <p>No orders found for the selected criteria.</p>
                    </div>
                )}
                <div style={{ marginTop: '32px', display: 'flex', justifyContent: 'center' }}>
                    <Pagination currentPage={pagination.page} totalPages={pagination.totalPages} onPageChange={handlePageChange} />
                </div>
            </div>

            {/* Manual Order, branch step: the branch decides which products are listed and where the order goes */}
            {modalOpen && orderStep === 0 && (
                <div className="modal-overlay active">
                    <div className="modal" style={{ maxWidth: '520px', width: '92%' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
                            <div>
                                <h3 style={{ margin: 0 }}>Create Manual Order</h3>
                                <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>Step 1 of {totalSteps} · Choose branch</p>
                            </div>
                            <button className="btn-outline" style={{ border: 'none', padding: '4px' }} onClick={() => setModalOpen(false)}>✕</button>
                        </div>
                        <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 12px' }}>
                            Products shown and the order itself will belong to this branch.
                        </p>
                        {branches.length === 0 && (
                            <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 12px' }}>No branches found yet. If you just opened this, give it a moment.</p>
                        )}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '45vh', overflowY: 'auto' }}>
                            {branches.map(b => {
                                const active = String(branchChoice) === String(b.id);
                                return (
                                    <button key={b.id} type="button" onClick={() => setBranchChoice(String(b.id))}
                                        style={{
                                            textAlign: 'left', padding: '14px 16px', borderRadius: '12px', cursor: 'pointer',
                                            border: `2px solid ${active ? 'var(--accent)' : 'var(--border-color)'}`,
                                            background: active ? 'var(--accent-light)' : 'white', color: 'var(--text-main)'
                                        }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '14px' }}>
                                            <MapPin size={16} /> {b.name}
                                        </div>
                                        {b.address && <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>{b.address}</div>}
                                    </button>
                                );
                            })}
                        </div>
                        {formData.items.length > 0 && String(branchChoice) !== String(formData.branchId) && (
                            <p style={{ fontSize: '12px', color: '#854d0e', background: '#fef9c3', borderRadius: '8px', padding: '8px 10px', margin: '16px 0 0' }}>
                                Switching branch clears the products you already selected.
                            </p>
                        )}
                        <div className="modal-actions" style={{ marginTop: '24px' }}>
                            <button type="button" className="btn-outline" style={{ flex: 1 }} onClick={() => setModalOpen(false)}>Cancel</button>
                            <button type="button" className="btn-primary" style={{ flex: 2, justifyContent: 'center', ...(branchChoice ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}
                                disabled={!branchChoice} onClick={confirmBranch}>
                                Continue <ArrowRight size={16} />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Manual Order, products step: pick products from a catalog-style grid */}
            {modalOpen && orderStep === 1 && (() => {
                const categoryOptions = [...new Map(products.filter(p => p.category).map(p => [p.category.id, p.category.name])).entries()];
                const query = productSearch.trim().toLowerCase();
                const visibleProducts = products.filter(p =>
                    (productCategory === 'all' || String(p.categoryId) === productCategory) &&
                    (!query || (p.name || '').toLowerCase().includes(query)));
                // A weighing counts as one item
                const itemCount = formData.items.reduce((n, i) => n + (isWeighed(i) ? 1 : i.quantity), 0);
                const chip = (active) => ({
                    padding: '6px 14px', borderRadius: '999px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
                    border: `1px solid ${active ? 'var(--accent)' : 'var(--border-color)'}`,
                    background: active ? 'var(--accent-light)' : 'white', color: active ? 'var(--accent)' : 'var(--text-main)'
                });
                return (
                    <div className="modal-overlay active">
                        <div className="modal" style={{ maxWidth: '960px', width: '94%', height: '90vh', padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                            <div style={{ padding: '24px 32px 16px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                                    <div>
                                        <h3 style={{ margin: 0 }}>Create Manual Order</h3>
                                        <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
                                            Step {productsStepNo} of {totalSteps} · Choose products
                                            {orderBranch && <> · <MapPin size={12} style={{ verticalAlign: '-1px' }} /> {orderBranch.name}</>}
                                            {branchStepShown && <> · <button type="button" onClick={() => { setBranchChoice(String(formData.branchId)); setOrderStep(0); }} style={{ background: 'none', border: 'none', color: 'var(--accent)', fontWeight: 600, fontSize: '13px', cursor: 'pointer', padding: 0 }}>Change</button></>}
                                        </p>
                                    </div>
                                    <button className="btn-outline" style={{ border: 'none', padding: '4px' }} onClick={() => setModalOpen(false)}>✕</button>
                                </div>
                                <div className="input-group" style={{ position: 'relative', margin: '0 0 12px' }}>
                                    <Search size={16} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                                    <input type="text" placeholder="Search products..." value={productSearch}
                                        onChange={e => setProductSearch(e.target.value)} style={{ paddingLeft: '40px' }} />
                                </div>
                                {categoryOptions.length > 0 && (
                                    <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
                                        <button type="button" style={chip(productCategory === 'all')} onClick={() => setProductCategory('all')}>All</button>
                                        {categoryOptions.map(([id, name]) => (
                                            <button type="button" key={id} style={chip(productCategory === String(id))} onClick={() => setProductCategory(String(id))}>{name}</button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div style={{ flex: 1, overflowY: 'auto', padding: '8px 32px 24px' }}>
                                {productsLoading ? (
                                    <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>Loading products...</div>
                                ) : visibleProducts.length === 0 ? (
                                    <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
                                        <PackageOpen size={48} style={{ opacity: 0.2, marginBottom: '12px' }} />
                                        <p>{products.length === 0 ? 'No products available for this branch.' : 'No products match your search.'}</p>
                                    </div>
                                ) : (
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: '16px' }}>
                                        {visibleProducts.map(prod => (
                                            <ManualOrderProductCard key={prod.id} product={prod}
                                                pack={formData.items.find(i => i.key === pieceKey(prod.id))}
                                                weighings={formData.items.filter(i => i.id === prod.id && isWeighed(i))}
                                                onAddPiece={addItem} onChangeQty={updateQty} onAddWeight={addWeighing} onRemove={removeItem} />
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div style={{ padding: '16px 32px', borderTop: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '12px', background: 'white' }}>
                                <div style={{ flex: 1 }}>
                                    <div style={{ fontWeight: 700 }}>{itemCount} {itemCount === 1 ? 'item' : 'items'} selected</div>
                                    <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Subtotal ₹{calculateTotal()}</div>
                                </div>
                                <button type="button" className="btn-outline" onClick={() => setModalOpen(false)}>Cancel</button>
                                <button type="button" className="btn-primary" disabled={formData.items.length === 0} style={formData.items.length === 0 ? { opacity: 0.5, cursor: 'not-allowed' } : undefined} onClick={() => setOrderStep(2)}>
                                    Continue <ArrowRight size={16} />
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* Manual Order, step 2: customer details and the selected items */}
            {modalOpen && orderStep === 2 && (
                <div className="modal-overlay active">
                    <div className="modal" style={{ maxWidth: '800px', width: '90%' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
                            <div>
                                <h3 style={{ margin: 0 }}>Create Manual Order</h3>
                                <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>Step {detailsStepNo} of {totalSteps} · Customer details</p>
                            </div>
                            <button className="btn-outline" style={{ border: 'none', padding: '4px' }} onClick={() => setModalOpen(false)}>✕</button>
                        </div>
                        <form onSubmit={handleSubmit}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '32px' }}>
                                <div>
                                    <div className="input-group">
                                        <label>How will the customer get it?</label>
                                        <div style={{ display: 'flex', gap: '8px' }}>
                                            {[['delivery', 'Delivery', Bike], ['pickup', 'Store pickup', Store]].map(([value, label, Icon]) => (
                                                <button key={value} type="button" aria-pressed={formData.fulfilmentType === value}
                                                    onClick={() => setFormData(prev => ({ ...prev, fulfilmentType: value }))}
                                                    style={{
                                                        flex: 1, padding: '10px', borderRadius: '10px', cursor: 'pointer', fontWeight: 700, fontSize: '13px',
                                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                                                        border: `2px solid ${formData.fulfilmentType === value ? 'var(--accent)' : 'var(--border-color)'}`,
                                                        background: formData.fulfilmentType === value ? 'var(--accent-light)' : 'white',
                                                        color: formData.fulfilmentType === value ? 'var(--accent)' : 'var(--text-main)'
                                                    }}>
                                                    <Icon size={16} /> {label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="input-group" style={{ position: 'relative' }}>
                                        <label>Customer Phone (WhatsApp)</label>
                                        <input type="text" placeholder="Start typing phone number..." value={formData.customerPhone} onChange={e => handlePhoneSearch(e.target.value)} onBlur={() => setTimeout(() => setCustomerSearchOpen(false), 200)} required />
                                        {customerSearchOpen && customerSearchResults.length > 0 && (
                                            <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'white', border: '1px solid var(--border-color)', borderRadius: '8px', zIndex: 100, maxHeight: '200px', overflowY: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
                                                {customerSearchResults.map(c => (
                                                    <div key={c.phone} onClick={() => selectCustomer(c)} style={{ padding: '10px 12px', cursor: 'pointer', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                        <span style={{ fontWeight: 600, fontSize: '13px' }}>{c.name}</span>
                                                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>+{c.phone}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    {manualNote && (
                                        <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', marginBottom: '20px', padding: '10px 12px', borderRadius: '10px', background: '#fef9c3', color: '#854d0e', fontSize: '13px' }}>
                                            <StickyNote size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                                            <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><b>Customer note:</b> {manualNote}</span>
                                        </div>
                                    )}
                                    <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: '20px', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}>
                                        <input type="checkbox" checked={!formData.whatsappUpdates} onChange={e => setFormData(prev => ({ ...prev, whatsappUpdates: !e.target.checked }))}
                                            style={{ width: '18px', height: '18px', flexShrink: 0, accentColor: 'var(--accent)' }} />
                                        <span>Don't send WhatsApp messages
                                            <span style={{ display: 'block', fontSize: '12px', fontWeight: 400, color: 'var(--text-muted)' }}>No status updates, invoice or rating request for this order.</span>
                                        </span>
                                    </label>
                                    <div className="input-group">
                                        <label>Customer Name</label>
                                        <input type="text" placeholder="e.g. John Doe" value={formData.customerName} onChange={e => setFormData({ ...formData, customerName: e.target.value })} required />
                                    </div>
                                    {!pickup && (<>
                                    {customerAddresses.length > 0 && (
                                        <div className="input-group">
                                            <label>Saved Addresses</label>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                                {customerAddresses.map(addr => (
                                                    <div
                                                        key={addr.id}
                                                        onClick={() => {
                                                            setSelectedAddressId(addr.id);
                                                            setFormData({ ...formData, address: addr.address, formattedAddress: addr.formattedAddress || addr.address, deliveryLatitude: addr.latitude ?? null, deliveryLongitude: addr.longitude ?? null });
                                                            setShowAddAddress(false);
                                                        }}
                                                        style={{
                                                            padding: '10px 12px',
                                                            borderRadius: '8px',
                                                            cursor: 'pointer',
                                                            border: `2px solid ${selectedAddressId === addr.id ? 'var(--accent)' : 'var(--border-color)'}`,
                                                            background: selectedAddressId === addr.id ? 'rgba(99,102,241,0.05)' : 'transparent',
                                                            fontSize: '13px',
                                                            lineHeight: 1.4
                                                        }}
                                                    >
                                                        {addr.formattedAddress || addr.address}
                                                    </div>
                                                ))}
                                                <button
                                                    type="button"
                                                    className="btn-outline"
                                                    style={{ padding: '6px 12px', fontSize: '12px', justifyContent: 'center' }}
                                                    onClick={() => setShowAddAddress(!showAddAddress)}
                                                >
                                                    {showAddAddress ? 'Cancel' : '+ Add New Address'}
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                    {showAddAddress && formData.customerPhone && (
                                        <div className="input-group" style={{ padding: '12px', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                                            <label>New Address</label>
                                            <textarea
                                                style={{ height: '80px', marginBottom: '8px' }}
                                                placeholder="Enter address..."
                                                value={newAddressText}
                                                onChange={e => setNewAddressText(e.target.value)}
                                            />
                                            <div style={{ display: 'flex', gap: '8px' }}>
                                                <button
                                                    type="button"
                                                    className="btn-primary"
                                                    style={{ flex: 1, justifyContent: 'center', fontSize: '13px', padding: '8px' }}
                                                    disabled={!newAddressText.trim()}
                                                    onClick={async () => {
                                                        const res = await fetch(`${API_ENDPOINTS.CUSTOMERS}/${formData.customerPhone}/addresses`, {
                                                            method: 'POST',
                                                            headers: getHeaders(),
                                                            body: JSON.stringify({ address: newAddressText.trim(), formattedAddress: newAddressText.trim() })
                                                        });
                                                        if (res.ok) {
                                                            const newAddr = await res.json();
                                                            setCustomerAddresses(prev => [newAddr, ...prev]);
                                                            setSelectedAddressId(newAddr.id);
                                                            setFormData(prev => ({ ...prev, address: newAddr.address, formattedAddress: newAddr.formattedAddress || newAddr.address, deliveryLatitude: newAddr.latitude ?? null, deliveryLongitude: newAddr.longitude ?? null }));
                                                            setNewAddressText('');
                                                            setShowAddAddress(false);
                                                        }
                                                    }}
                                                >
                                                    Save Address
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                    {!customerAddresses.length && formData.customerPhone && (
                                        <div style={{ marginBottom: '16px' }}>
                                            <button
                                                type="button"
                                                className="btn-outline"
                                                style={{ padding: '6px 12px', fontSize: '12px', justifyContent: 'center' }}
                                                onClick={() => setShowAddAddress(!showAddAddress)}
                                            >
                                                {showAddAddress ? 'Cancel' : '+ Add New Address'}
                                            </button>
                                        </div>
                                    )}
                                    <div className="input-group">
                                        <label>Full Address</label>
                                        <textarea style={{ height: '100px' }} value={formData.address} onChange={e => { setSelectedAddressId(null); setFormData({ ...formData, address: e.target.value, deliveryLatitude: null, deliveryLongitude: null }); }} required />
                                    </div>
                                    </>)}
                                    <div className="input-group">
                                        <label>Payment Mode</label>
                                        <select value={formData.paymentMethod} onChange={e => setFormData({ ...formData, paymentMethod: e.target.value })}>
                                            <option value="Cash on Delivery">Cash on Delivery</option>
                                            <option value="Online Payment">Online Payment</option>
                                        </select>
                                    </div>
                                    <div className="input-group">
                                        <label>Discount Amount (₹)</label>
                                        <input type="number" min="0" step="0.01" placeholder="0" value={formData.discountAmount} onChange={e => setFormData({ ...formData, discountAmount: e.target.value })} />
                                    </div>
                                    {!pickup && (
                                    <div className="input-group">
                                        <label>Delivery Fee (₹)</label>
                                        <input type="number" min="0" step="0.01" placeholder={`Auto: ₹${autoDeliveryFee}`} value={deliveryFeeInput} onChange={e => setDeliveryFeeInput(e.target.value)} />
                                        <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '6px 0 0' }}>
                                            {deliveryFeeInput !== ''
                                                ? 'Using the fee you entered. Clear it to go back to the automatic fee.'
                                                : deliveryQuote?.enabled
                                                    ? 'Calculated from the branch delivery fee rules. Type an amount to change it, or 0 for free delivery.'
                                                    : 'This branch has no delivery fee set. Type an amount to charge one.'}
                                        </p>
                                        {deliveryQuote?.usesDistance && deliveryQuote.distanceKm == null && (
                                            <p style={{ fontSize: '12px', color: '#854d0e', background: '#fef9c3', borderRadius: '8px', padding: '8px 10px', margin: '8px 0 0' }}>
                                                This address has no map location, so the distance can't be worked out. The automatic fee assumes the nearest zone. Enter the delivery fee yourself if it should be different.
                                            </p>
                                        )}
                                    </div>
                                    )}
                                    {orderBranch && (
                                        <div className="input-group">
                                            <label>Branch</label>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '12px 16px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-app)', fontSize: '14px', fontWeight: 600 }}>
                                                <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><MapPin size={16} /> {orderBranch.name}</span>
                                                {branchStepShown && (
                                                    <button type="button" onClick={() => { setBranchChoice(String(formData.branchId)); setOrderStep(0); }} style={{ background: 'none', border: 'none', color: 'var(--accent)', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>Change</button>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                                        <h4 style={{ margin: 0 }}>Order Items</h4>
                                        <button type="button" onClick={() => setOrderStep(1)} style={{ background: 'none', border: 'none', color: 'var(--accent)', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>+ Add more products</button>
                                    </div>
                                    <div style={{ maxHeight: '300px', overflowY: 'auto', marginBottom: '24px' }}>
                                        {formData.items.length === 0 && <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>No items selected. Go back to choose products.</p>}
                                        {formData.items.map(item => (
                                            <ManualOrderItemRow key={item.key} item={item} product={products.find(p => p.id === item.id)}
                                                otherGrams={formData.items.reduce((sum, i) => sum + (i.id === item.id && i.key !== item.key && isWeighed(i) ? itemGrams(i) : 0), 0)}
                                                canBePiece={!formData.items.some(i => i.key === pieceKey(item.id))}
                                                onChangeQty={updateQty} onSetWeight={setLineWeight} onSellByWeight={sellByWeight} onSellByPiece={sellByPiece} onRemove={removeItem} />
                                        ))}
                                        {products.length > 0 && formData.items.some(i => !isWeighed(i) && products.find(p => p.id === i.id)?.pricePerKg == null) && (
                                            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '4px 0 0' }}>
                                                To type a weight for an item, first set it to Both or Offline in Products for this branch, with a Price per kg.
                                            </p>
                                        )}
                                    </div>
                                    <div style={{ borderTop: '2px dashed var(--border-color)', paddingTop: '16px' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', color: 'var(--text-muted)' }}>
                                                <span>Subtotal</span>
                                                <span>₹{calculateTotal()}</span>
                                            </div>
                                            {parseFloat(formData.discountAmount) > 0 && (
                                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', color: 'var(--success)' }}>
                                                    <span>Discount</span>
                                                    <span>-₹{parseFloat(formData.discountAmount).toFixed(2)}</span>
                                                </div>
                                            )}
                                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', color: deliveryFee > 0 ? 'var(--text-muted)' : 'var(--success)' }}>
                                                <span>{pickup ? 'Store pickup' : 'Delivery Fee'}{!pickup && deliveryFeeInput === '' && deliveryQuote?.distanceKm != null ? ` (${deliveryQuote.distanceKm} km)` : ''}</span>
                                                <span>{pickup ? 'No delivery fee' : deliveryFee > 0 ? `+₹${deliveryFee}` : 'Free (₹0)'}</span>
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '18px', fontWeight: 800 }}>
                                                <span>Total Amount</span>
                                                <span>₹{afterDiscount + deliveryFee}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div className="modal-actions" style={{ marginTop: '32px' }}>
                                <button type="button" className="btn-outline" onClick={() => setOrderStep(1)}><ArrowLeft size={16} /> Back</button>
                                <button type="button" className="btn-outline" style={{ flex: 1 }} onClick={() => setModalOpen(false)}>Cancel</button>
                                <button type="submit" className="btn-primary" style={{ flex: 2, justifyContent: 'center' }} disabled={placingOrder}>{placingOrder ? 'Placing order...' : 'Place Manual Order'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Address View Modal */}
            {addressModalOpen && (
                <div className="modal-overlay active">
                    <div className="modal" style={{ maxWidth: '400px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
                            <h3>Delivery Address</h3>
                            <button className="btn-outline" style={{ border: 'none', padding: '4px' }} onClick={() => setAddressModalOpen(false)}>✕</button>
                        </div>
                        <div style={{ background: 'var(--bg-app)', padding: '20px', borderRadius: '16px', fontSize: '14px', lineHeight: 1.6, color: 'var(--text-main)', marginBottom: '24px' }}>
                            <div style={{ fontWeight: 700, marginBottom: '8px' }}>📍 {selectedAddress}</div>
                            {selectedRawAddress?.startsWith('http') && selectedRawAddress !== selectedAddress && (
                                <div style={{ fontSize: '12px', color: 'var(--text-muted)', wordBreak: 'break-all' }}>{selectedRawAddress}</div>
                            )}
                            {selectedRawAddress && !selectedRawAddress.startsWith('http') && selectedRawAddress !== selectedAddress && (
                                <div style={{ fontSize: '13px', color: 'var(--text-muted)', borderTop: '1px dashed var(--border-color)', marginTop: '12px', paddingTop: '12px' }}>
                                    {selectedRawAddress}
                                </div>
                            )}
                        </div>
                        <div style={{ display: 'flex', gap: '12px' }}>
                            <button className="btn-outline" style={{ flex: 1, justifyContent: 'center' }} onClick={() => copyToClipboard(selectedAddress, 'addr')}>
                                {copiedId === 'addr' ? <Check size={18} /> : <Copy size={18} />} {copiedId === 'addr' ? 'Copied!' : 'Copy'}
                            </button>
                            {selectedRawAddress?.startsWith('http') && (
                                <a
                                    href={selectedRawAddress}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn-primary"
                                    style={{ flex: 1, justifyContent: 'center', textDecoration: 'none' }}
                                >
                                    <MapPin size={18} /> Open in Maps
                                </a>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Customer Order History Modal */}
            {customerHistoryOpen && (
                <div className="modal-overlay active">
                    <div className="modal" style={{ maxWidth: '800px', padding: '32px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
                            <h3>Order History: {customerHistoryName} <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '14px' }}>+{customerHistoryPhone}</span></h3>
                            <button className="btn-outline" style={{ border: 'none', padding: '4px' }} onClick={() => setCustomerHistoryOpen(false)}>✕</button>
                        </div>
                        <table className="modern-table">
                            <thead>
                                <tr>
                                    <th>Order</th>
                                    <th>Date</th>
                                    <th>Total</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {customerHistory.map(order => (
                                    <tr key={order.id}>
                                        <td style={{ fontWeight: 700 }}>#{order.id}</td>
                                        <td>{format(new Date(order.createdAt), 'dd MMM yyyy, hh:mm a')}</td>
                                        <td>
                                            <div style={{ fontWeight: 700 }}>₹{order.total}</div>
                                            <DeliveryFeeNote order={order} />
                                        </td>
                                        <td>
                                            <span className={`status-pill ${order.status === 'delivered' ? 'success' : order.status === 'cancelled' ? 'danger' : 'warning'}`}>
                                                {order.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {customerHistory.length === 0 && (
                            <p style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No previous orders found for this customer.</p>
                        )}

                        {customerHistoryPagination.totalPages > 1 && (
                            <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'center' }}>
                                <Pagination
                                    currentPage={customerHistoryPagination.page}
                                    totalPages={customerHistoryPagination.totalPages}
                                    onPageChange={(page) => fetchCustomerOrders({ customerPhone: customerHistoryPhone, customer: { name: customerHistoryName } }, page)}
                                />
                            </div>
                        )}

                        <div style={{ marginTop: '32px' }}>
                            <button className="btn-primary" style={{ width: '100%', justifyContent: 'center' }} onClick={() => { setCustomerHistoryOpen(false); setCustomerHistory([]); }}>Done</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Order Details View Modal */}
            {viewModalOpen && viewingOrder && (
                <div className="modal-overlay active">
                    <div className="modal" style={{ maxWidth: '600px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
                            <div>
                                <h3 style={{ marginBottom: '4px' }}>Order Details</h3>
                                <p style={{ fontSize: '13px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    Order ID: #{viewingOrder.id} <OrderSourceTag source={viewingOrder.source} /> {isPickup(viewingOrder) && <PickupTag />} {viewingOrder.whatsappUpdates === false && <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>· No WhatsApp messages</span>}
                                </p>
                            </div>
                            <button className="btn-outline" style={{ border: 'none', padding: '4px' }} onClick={() => setViewModalOpen(false)}>✕</button>
                        </div>

                        <div style={{ background: 'var(--bg-app)', padding: '16px', borderRadius: '12px', marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Calendar size={16} color="var(--text-muted)" />
                                <span style={{ fontWeight: 600 }}>{format(new Date(viewingOrder.createdAt), 'dd MMMM yyyy')}</span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Clock size={16} color="var(--text-muted)" />
                                <span style={{ fontWeight: 600 }}>{format(new Date(viewingOrder.createdAt), 'hh:mm a')}</span>
                            </div>
                        </div>

                        {viewingOrder.customerNote ? (
                            <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', marginBottom: '20px', padding: '12px 16px', borderRadius: '12px', background: '#fef9c3', color: '#854d0e', border: '1px solid #fde047' }}>
                                <StickyNote size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase' }}>Customer note</div>
                                    <div style={{ fontSize: '14px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{viewingOrder.customerNote}</div>
                                </div>
                                <button type="button" onClick={() => setNoteOrder(viewingOrder)} style={{ flexShrink: 0, background: 'none', border: 'none', color: '#854d0e', fontSize: '12px', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline', padding: 0 }}>Edit</button>
                            </div>
                        ) : (
                            <button type="button" className="btn-outline" onClick={() => setNoteOrder(viewingOrder)} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '20px', padding: '6px 12px', fontSize: '13px' }}>
                                <StickyNote size={14} /> Add customer note
                            </button>
                        )}

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '24px' }}>
                            <div>
                                <h4 style={{ fontSize: '12px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '8px' }}>Customer Info</h4>
                                <p style={{ fontWeight: 700 }}>{viewingOrder.customer?.name || 'N/A'}</p>
                                <p style={{ fontSize: '14px', color: 'var(--text-muted)' }}>{viewingOrder.customerPhone}</p>
                            </div>
                            <div>
                                <h4 style={{ fontSize: '12px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '8px' }}>Payment Details</h4>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    <span className={`status-pill ${viewingOrder.paymentStatus === 'paid' ? 'success' : 'warning'}`} style={{ alignSelf: 'flex-start' }}>
                                        {viewingOrder.paymentStatus || 'unpaid'}
                                    </span>
                                    <div style={{ fontSize: '13px', fontWeight: 600 }}>
                                        Mode: <span style={{ color: 'var(--accent)' }}>{viewingOrder.paymentMethod || 'N/A'}</span>
                                    </div>
                                    {viewingOrder.appliedOfferCode && (
                                        <div style={{ fontSize: '12px', background: '#ecfdf5', color: '#059669', padding: '4px 8px', borderRadius: '6px', fontWeight: 700, border: '1px dashed #10b981', display: 'inline-block', alignSelf: 'flex-start' }}>
                                            OFFER: {viewingOrder.appliedOfferCode}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div style={{ marginBottom: '32px' }}>
                            <h4 style={{ fontSize: '12px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '8px' }}>Location Details</h4>
                            <div style={{ background: 'var(--bg-app)', padding: '16px', borderRadius: '12px', fontSize: '13px', lineHeight: 1.5, border: '1px solid var(--border-color)' }}>
                                <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                                    {isPickup(viewingOrder) ? 'Collected from the store' : <>📍 {viewingOrder.formattedAddress || viewingOrder.address}</>}
                                </div>
                                {viewingOrder.distanceFromBranch != null && (
                                    <div style={{ marginTop: '8px', color: 'var(--accent)', fontWeight: 700, fontSize: '14px' }}>
                                        📏 {viewingOrder.distanceFromBranch} km from hub
                                    </div>
                                )}
                                {viewingOrder.address?.startsWith('http') ? (
                                    <div style={{ marginTop: '12px' }}>
                                        <a href={viewingOrder.address} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
                                            <MapPin size={14} /> Open in Google Maps
                                        </a>
                                    </div>
                                ) : (
                                    viewingOrder.address && viewingOrder.address !== viewingOrder.formattedAddress && (
                                        <div style={{ marginTop: '8px', color: 'var(--text-muted)', fontSize: '12px' }}>
                                            {viewingOrder.address}
                                        </div>
                                    )
                                )}
                            </div>
                        </div>

                        {!isPickup(viewingOrder) && (
                        <div style={{ marginBottom: '24px' }}>
                            <h4 style={{ fontSize: '12px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '8px' }}>Delivery Assignment</h4>
                            {viewingOrder.deliveryBoy ? (
                                <div style={{ padding: '12px 16px', background: '#f0fdf4', borderRadius: '12px', border: '1px solid #bbf7d0', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px' }}>
                                    <Bike size={20} color="#16a34a" />
                                    <div>
                                        <div style={{ fontWeight: 700, color: '#166534' }}>{viewingOrder.deliveryBoy.name}</div>
                                        <div style={{ fontSize: '13px', color: '#166534' }}>
                                            {viewingOrder.deliveryBoy.phone} — <span className={`status-pill ${viewingOrder.deliveryBoy.status === 'active' ? 'success' : 'danger'}`} style={{ padding: '1px 6px', fontSize: '11px' }}>{viewingOrder.deliveryBoy.status}</span>
                                        </div>
                                    </div>
                                </div>
                            ) : viewingOrder.status === 'pending' ? (
                                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                    <select
                                        style={{ flex: 1, padding: '10px 14px', borderRadius: '12px', border: '1px solid var(--border-color)', fontSize: '14px', background: 'white' }}
                                        value={selectedDeliveryBoyId}
                                        onChange={e => setSelectedDeliveryBoyId(e.target.value)}
                                    >
                                        <option value="">Select delivery boy…</option>
                                        {deliveryBoys
                                            .filter(b => b.status === 'active')
                                            .map(b => (
                                                <option key={b.id} value={b.id}>{b.name} ({b.phone})</option>
                                            ))}
                                    </select>
                                    <button
                                        className="btn-primary"
                                        style={{ whiteSpace: 'nowrap' }}
                                        disabled={!selectedDeliveryBoyId}
                                        onClick={handleAssignDeliveryBoy}
                                    >
                                        <Check size={16} /> Assign
                                    </button>
                                </div>
                            ) : (
                                <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Not assigned</div>
                            )}
                        </div>
                        )}

                        <h4 style={{ fontSize: '12px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '12px' }}>Ordered Items</h4>
                        <div style={{ border: '1px solid var(--border-color)', borderRadius: '16px', overflow: 'hidden', marginBottom: '32px' }}>
                            <table className="modern-table" style={{ margin: 0 }}>
                                <thead style={{ background: 'var(--bg-app)' }}>
                                    <tr>
                                        <th style={{ padding: '12px 20px' }}>Item</th>
                                        <th style={{ padding: '12px 20px' }}>Qty</th>
                                        <th style={{ padding: '12px 20px' }}>Price</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {viewingOrder.items?.flatMap((item, i) => {
                                        if (item.isCatalog && item.description) {
                                            const parsed = parseCatalogDescription(item.description);
                                            if (parsed.length > 0) {
                                                return parsed.map((p, pi) => (
                                                    <tr key={`${i}-${pi}`}>
                                                        <td style={{ padding: '12px 20px', border: 'none' }}>{p.name}</td>
                                                        <td style={{ padding: '12px 20px', border: 'none' }}>{p.quantity}</td>
                                                        <td style={{ padding: '12px 20px', border: 'none' }}>₹{p.price}</td>
                                                    </tr>
                                                ));
                                            }
                                        }
                                        return (
                                            <tr key={i}>
                                                <td style={{ padding: '12px 20px', border: 'none' }}>{item.name}</td>
                                                <td style={{ padding: '12px 20px', border: 'none', whiteSpace: 'nowrap' }}>{isWeighed(item) ? quantityLabel(item) : item.quantity}</td>
                                                <td style={{ padding: '12px 20px', border: 'none' }}>
                                                    {isWeighed(item) ? <>₹{item.price}/kg <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>(₹{lineAmount(item)})</span></> : `₹${item.price}`}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                                <tfoot style={{ background: 'var(--bg-app)', fontWeight: 800 }}>
                                    {(viewingOrder.discountAmount > 0 || viewingOrder.deliveryFee > 0) && (
                                        <tr style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                                            <td colSpan="2" style={{ padding: '8px 20px', border: 'none' }}>Subtotal</td>
                                            <td style={{ padding: '8px 20px', border: 'none' }}>₹{(viewingOrder.total - (viewingOrder.deliveryFee || 0) + (viewingOrder.discountAmount || 0)).toFixed(2)}</td>
                                        </tr>
                                    )}
                                    {viewingOrder.discountAmount > 0 && (
                                        <tr style={{ fontSize: '13px', color: 'var(--success)' }}>
                                            <td colSpan="2" style={{ padding: '8px 20px', border: 'none' }}>Discount</td>
                                            <td style={{ padding: '8px 20px', border: 'none' }}>-₹{viewingOrder.discountAmount}</td>
                                        </tr>
                                    )}
                                    {!isPickup(viewingOrder) && (
                                    <tr style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                                        <td colSpan="2" style={{ padding: '8px 20px', border: 'none' }}>
                                            Delivery Fee{viewingOrder.deliveryFee > 0 && viewingOrder.deliveryDistanceKm != null ? ` (${Number(viewingOrder.deliveryDistanceKm).toFixed(1)} km)` : ''}
                                        </td>
                                        <td style={{ padding: '8px 20px', border: 'none', color: viewingOrder.deliveryFee > 0 ? undefined : 'var(--success)' }}>
                                            {viewingOrder.deliveryFee > 0 ? `+₹${viewingOrder.deliveryFee}` : 'Free (₹0)'}
                                        </td>
                                    </tr>
                                    )}
                                    <tr style={{ fontSize: '16px' }}>
                                        <td colSpan="2" style={{ padding: '12px 20px', border: 'none' }}>Total Amount</td>
                                        <td style={{ padding: '12px 20px', border: 'none' }}>₹{viewingOrder.total}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>

                        <div className="modal-actions" style={{ gap: '12px' }}>
                            {!isPickup(viewingOrder) && (
                                <button className="btn-outline" style={{ flex: 1, justifyContent: 'center', borderColor: '#25d366', color: '#25d366' }} onClick={() => handleForwardToDelivery(viewingOrder)}>
                                    <Send size={16} /> Forward to Delivery
                                </button>
                            )}
                            <button className="btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setViewModalOpen(false)}>Close Details</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Cancellation Modal */}
            {cancelModalOpen && (
                <div className="modal-overlay active">
                    <div className="modal" style={{ maxWidth: '400px' }}>
                        <h3>Cancel Order</h3>
                        <p style={{ fontSize: '14px', color: 'var(--text-muted)', margin: '12px 0 24px' }}>Please provide a reason for cancelling this order.</p>
                        <div className="input-group">
                            <label>Reason</label>
                            <input type="text" placeholder="Out of stock, invalid address..." value={cancellationReason} onChange={e => setCancellationReason(e.target.value)} autoFocus />
                        </div>
                        <div className="modal-actions" style={{ marginTop: '24px' }}>
                            <button className="btn-outline" style={{ flex: 1 }} onClick={() => { setCancelModalOpen(false); setOrderToCancel(null); }}>Keep Order</button>
                            <button className="btn-primary" style={{ flex: 1, background: 'var(--danger)', boxShadow: 'none' }} onClick={confirmCancellation}>Confirm Cancellation</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Payment Modal */}
            {paymentModalOpen && (
                <div className="modal-overlay active">
                    <div className="modal" style={{ maxWidth: '400px' }}>
                        <h3>{paymentModalMode === 'mark-paid' ? 'Mark as Paid' : 'Update Payment Mode'}</h3>
                        <p style={{ fontSize: '14px', color: 'var(--text-muted)', margin: '12px 0 24px' }}>
                            {paymentModalMode === 'mark-paid' ? 'How was the payment collected?' : 'Select the payment mode'}
                        </p>
                        <div className="modal-actions" style={{ marginTop: '8px' }}>
                            <button className="btn-outline" style={{ flex: 1 }} onClick={() => { setPaymentModalOpen(false); setOrderToMarkPaid(null); }}>Cancel</button>
                            <button className="btn-primary" style={{ flex: 1 }} onClick={() => confirmPaid('cash')}>Cash</button>
                            <button className="btn-primary" style={{ flex: 1, background: 'var(--accent)' }} onClick={() => confirmPaid('account')}>Account</button>
                        </div>
                    </div>
                </div>
            )}

            {noteOrder && (
                <CustomerNoteModal
                    name={noteOrder.customer?.name}
                    phone={noteOrder.customerPhone}
                    note={noteOrder.customerNote}
                    onSave={saveCustomerNote}
                    onClose={() => setNoteOrder(null)}
                />
            )}
        </div>
    );
}
