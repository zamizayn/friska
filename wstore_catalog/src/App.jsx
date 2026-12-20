import React, { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import axios from 'axios';
import {
  ShoppingCart,
  Plus,
  Minus,
  Send,
  Search,
  Loader2,
  X,
  User,
  MapPin,
  MessageSquare,
  ShoppingBag,
  ChevronRight,
  Clock
} from 'lucide-react';

import logo from './assets/logo.png';
import Landing from './components/Landing';
import { InstallIcon } from './components/InstallPrompt';
import BranchPicker from './components/BranchPicker';
import { readStorage, writeStorage, loadCart } from './branches';
import DeliveryAddress from './components/DeliveryAddress';
import { useSavedAddresses, canDeliver, addressLine } from './savedAddresses';
import { loadNewAddress, storeNewAddress, newAddressLines, alreadySaved } from './newAddress';
import { formatDeliveryTime } from './deliveryTime';
import './deliveryTime.css';

const API_BASE = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL}/api/app`
  : '/api/app';

// "Chicken", " chicken " and "CHICKEN" are one category; '' for a product without one
const categoryKey = (name) => (name || '').trim().toLowerCase();

function App() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  // The cart belongs to one branch; `branchId` records which, so it is never saved under another
  const [cartStore, setCartStore] = useState({ branchId: null, items: [] });
  const cart = cartStore.items;
  const setCart = (next) => setCartStore(store => ({ ...store, items: typeof next === 'function' ? next(store.items) : next }));
  const [chosenBranchId, setChosenBranchId] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [showLaunchMessage, setShowLaunchMessage] = useState(false);
  const [bannerIndex, setBannerIndex] = useState(0);

  const normalizeImage = (url) => (url || '').replace(/^http:\/\//, 'https://');

  const branches = useMemo(() => data?.branches || [], [data]);
  // With one branch there is nothing to choose
  const branchId = branches.length === 1 ? branches[0].id
    : (branches.some(b => b.id === chosenBranchId) ? chosenBranchId : null);
  const branch = branches.find(b => b.id === branchId) || null;
  const needsBranch = branches.length > 1 && !branchId;
  const inBranch = (item) => branches.length === 0 || item.branchId === branchId;
  // Delivery time is set per branch; a product shows its own branch's
  const branchEta = (id) => formatDeliveryTime(branches.find(b => b.id === id)?.deliveryTimeMinutes);

  const banners = useMemo(() => {
    if (!data?.banners?.length) return [];
    return data.banners.filter(inBranch).map(b => ({ ...b, image: normalizeImage(b.image) }));
  }, [data, branchId]);

  // Categories are matched by name, not id: a product can be saved with another branch's category
  // of the same name, and it must still show under that name here. A product whose category exists
  // only in another branch adds that name, so every product can be reached from a chip.
  const categories = useMemo(() => {
    const byKey = new Map();
    const add = (name) => {
      const key = categoryKey(name);
      if (key && !byKey.has(key)) byKey.set(key, { key, name: name.trim() });
    };
    (data?.categories || []).filter(inBranch).forEach(c => add(c.name));
    (data?.products || []).filter(inBranch).forEach(p => add(p.category?.name));
    return [...byKey.values()];
  }, [data, branchId]);

  useEffect(() => {
    setBannerIndex(0);
    if (banners.length <= 1) return;
    const timer = setInterval(() => {
      setBannerIndex(prev => (prev + 1) % banners.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [banners.length, branchId]);

  const location = useLocation();
  const username = location.pathname.split('/').pop() || 'friska';

  const isRoot = location.pathname === '/' || location.pathname === '';

  // Opened from the WhatsApp link: remember the customer and clear the key from the address bar
  const { customer, checking, forget, ...verification } = useSavedAddresses(API_BASE, isRoot ? null : username);
  const [addressOpen, setAddressOpen] = useState(false);
  // undefined = not chosen yet (use the suggestion); null = "share it in WhatsApp"; 'new' = the one added here
  const [pickedAddressId, setPickedAddressId] = useState(undefined);
  const [newAddress, setNewAddress] = useState(null);
  useEffect(() => { setNewAddress(isRoot ? null : loadNewAddress(username)); }, [username, isRoot]);
  // True while the new-address form is open: the order waits, so it can't go to another address
  const [editingAddress, setEditingAddress] = useState(false);

  useEffect(() => {
    if (isRoot) return;
    const fetchData = async () => {
      try {
        const response = await axios.get(`${API_BASE}/catalog/${username}`);
        setData({
          ...response.data,
          products: (response.data.products || []).map(p => ({ ...p, image: normalizeImage(p.image) }))
        });
        setLoading(false);
      } catch (err) {
        setError(err.response?.data?.error || 'Failed to load catalog');
        setLoading(false);
      }
    };
    fetchData();
    setChosenBranchId(Number(readStorage(`branch_${username}`)) || null);
  }, [username, isRoot]);

  // Ask for a branch on the first visit (or if the remembered one no longer exists)
  useEffect(() => {
    if (needsBranch) setPickerOpen(true);
  }, [needsBranch]);

  // Each branch keeps its own cart
  useEffect(() => {
    if (!data || !branchId) return;
    setCartStore({ branchId, items: loadCart(username, branchId, data.products.filter(p => p.branchId === branchId)) });
    setSelectedCategory(null);
    setSelectedProduct(null);
  }, [data, branchId, username]);

  useEffect(() => {
    if (!cartStore.branchId) return;
    writeStorage(`cart_${username}_${cartStore.branchId}`, JSON.stringify(cartStore.items));
  }, [cartStore, username]);

  const chooseBranch = (id) => {
    writeStorage(`branch_${username}`, String(id));
    setChosenBranchId(id);
    setPickerOpen(false);
    setIsCartOpen(false);
  };

  const filteredProducts = useMemo(() => {
    if (!data) return [];
    return data.products.filter(inBranch).filter(p => {
      const matchesCategory = selectedCategory ? categoryKey(p.category?.name) === selectedCategory : true;
      const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [data, selectedCategory, searchQuery, branchId]);

  const addToCart = (product) => {
    if (needsBranch) return setPickerOpen(true);
    if (isOutOfStock(product)) return;
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const updateQuantity = (id, delta) => {
    setCart(prev => prev.map(item => {
      if (item.id === id) {
        const newQty = Math.max(0, item.quantity + delta);
        return newQty === 0 ? null : { ...item, quantity: newQty };
      }
      return item;
    }).filter(Boolean));
  };

  // The address added here, unless the server already lists it
  const addedAddress = newAddress && !alreadySaved(newAddress, customer?.addresses) ? newAddress : null;
  // Suggest the most recent saved address the branch delivers to, else the one added here
  const deliverable = [...(customer?.addresses || []), ...(addedAddress ? [addedAddress] : [])]
    .filter(a => canDeliver(branch, a));
  const selectedAddress = pickedAddressId === null ? null
    : (deliverable.find(a => a.id === pickedAddressId) || deliverable[0] || null);

  const saveNewAddress = (address) => {
    storeNewAddress(username, address);
    setNewAddress(address);
    setPickedAddressId('new');
  };
  const removeNewAddress = () => {
    storeNewAddress(username, null);
    setNewAddress(null);
    setPickedAddressId(undefined);
  };

  const totalAmount = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartEta = cart.length ? branchEta(cartStore.branchId) : '';

  const isOutOfStock = (product) => typeof product.stock === 'number' && product.stock <= 0;

  const getDiscountPercent = (product) => {
    const mrp = Number(product?.mrp) || 0;
    const price = Number(product?.price) || 0;
    if (!mrp || mrp <= price) return 0;
    const percent = Math.round(((mrp - price) / mrp) * 100);
    return percent >= 1 ? percent : 0;
  };

  const detailDiscount = selectedProduct ? getDiscountPercent(selectedProduct) : 0;

  // The shop's WhatsApp number: where orders (and the address check) are sent
  const whatsappNumber = data?.tenant?.whatsappSettings?.phone || '917012738756';

  const addressesAvailable = !!data?.savedAddresses;
  // "Not you?" also clears the address added on this device
  const forgetCustomer = () => { forget(); removeNewAddress(); };

  // Offer saved addresses as soon as the catalog opens (after the branch is chosen). Skipping is
  // remembered; a verification still in progress (the tab reloaded) reopens it.
  const promptKey = `address_prompt_${username}`;
  const branchReady = !!data && !needsBranch && !pickerOpen;
  useEffect(() => {
    if (!addressesAvailable || !branchReady || checking || customer || isCartOpen) return;
    if (verification.pending || !readStorage(promptKey)) setAddressOpen(true);
  }, [addressesAvailable, branchReady, checking, !!customer, !!verification.pending]);

  const closeAddress = () => {
    writeStorage(promptKey, 'seen');
    setAddressOpen(false);
  };

  const handleCheckout = () => {
    if (cart.length === 0) return;
    if (needsBranch) return setPickerOpen(true);
    if (editingAddress) return;

    if (data && !data.launched) {
      setShowLaunchMessage(true);
      return;
    }

    let message = `*New Order from Visual Catalog* 🛍️\n\n`;
    message += `📦 *Items:*\n`;
    cart.forEach(item => {
      message += `• ${item.name} x${item.quantity} - ₹${item.price * item.quantity}\n`;
    });
    message += `\n*Total Amount: ₹${totalAmount}*`;
    if (cartEta) message += `\n🚚 Estimated delivery: ${cartEta}`;
    // The bot reads [B<id>] to send the order to this branch
    if (branch) message += `\n\n🏪 ${branch.name} [B${branch.id}]`;
    // [A<id>] names the saved address; the bot checks it belongs to the number that sends this
    // A new address travels with the order itself (marked [N]) and the bot saves it
    if (selectedAddress?.id === 'new') message += newAddressLines(selectedAddress);
    else if (selectedAddress) message += `\n📍 Deliver to: ${addressLine(selectedAddress)} [A${selectedAddress.id}]`;

    const encodedMessage = encodeURIComponent(message);
    window.open(`https://wa.me/${whatsappNumber}?text=${encodedMessage}`, '_blank');

    setCart([]);
    setIsCartOpen(false);
  };

  if (isRoot) return <Landing />;

  if (loading) return (
    <div className="catalog-layout">
      <header className="catalog-header">
        <div className="catalog-header-inner">
          <div className="skeleton" style={{ height: '32px', width: '120px', borderRadius: '8px' }}></div>
          <div className="skeleton" style={{ height: '40px', width: '40px', borderRadius: '12px' }}></div>
        </div>
      </header>
      <div className="container">
        <div className="skeleton" style={{ height: '50px', width: '100%', borderRadius: '16px', margin: '1.5rem 0' }}></div>
        <div className="flex gap-3 mb-8 overflow-hidden">
          {[1, 2, 3, 4].map(i => <div key={i} className="skeleton" style={{ height: '36px', minWidth: '80px', borderRadius: '20px' }}></div>)}
        </div>
        <div className="product-grid">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="skeleton-card">
              <div className="skeleton-image skeleton"></div>
              <div className="skeleton-line skeleton"></div>
              <div className="skeleton-line short skeleton"></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  if (error) return (
    <div className="error-container">
      <div className="error-card">
        <X size={48} className="error-icon" />
        <h2 className="error-title">Something went wrong</h2>
        <p className="error-message">{error}</p>
        <button onClick={() => window.location.reload()} className="error-btn">Try Again</button>
      </div>
    </div>
  );

  return (
    <div className="catalog-layout">
      <header className="catalog-header">
        <div className="catalog-header-inner">
          <div className="store-logo-container">
            <img src={data.tenant.logo || logo} alt={data.tenant.name} className="store-logo" />
            <span className="store-brand">{data.tenant.name || 'Friska'}</span>
          </div>
          <button onClick={() => setIsCartOpen(true)} className="cart-icon-btn">
            <ShoppingCart size={22} strokeWidth={2.5} />
            {totalItems > 0 && (
              <span className="cart-badge">
                {totalItems}
              </span>
            )}
          </button>
          <InstallIcon />
        </div>
      </header>

      <div className="container">
        {branches.length > 1 && (
          <button type="button" className="branch-bar" onClick={() => setPickerOpen(true)}>
            <MapPin size={18} />
            <span className="branch-bar-name">{branch ? branch.name : 'No branch selected'}</span>
            <span className="branch-bar-change">{branch ? 'Change' : 'Choose'}</span>
          </button>
        )}
        {(addressesAvailable || selectedAddress) && !checking && (
          <button type="button" className="branch-bar address-bar" onClick={() => setAddressOpen(true)}>
            <span className="address-bar-icon"><Send size={18} /></span>
            <span className="address-bar-text">
              <span className="address-bar-label">{selectedAddress ? 'Deliver to' : 'Delivery address'}</span>
              <span className="branch-bar-name">
                {selectedAddress
                  ? (selectedAddress.text || 'Saved location')
                  : (customer ? 'Choose a delivery address' : 'Use my saved addresses')}
              </span>
            </span>
            <span className="branch-bar-change">
              {selectedAddress ? 'Change' : customer ? 'Choose' : 'Add'} <ChevronRight size={14} strokeWidth={3} />
            </span>
          </button>
        )}
        {banners.length > 0 && (
          <div className="banner-carousel">
            <div className="banner-slider" style={{ transform: `translateX(-${bannerIndex * 100}%)` }}>
              {banners.map(banner => (
                <div className="banner-slide" key={banner.id}>
                  <img src={banner.image} alt={banner.title || 'Offer'} className="banner-image" />
                  {banner.title && <div className="banner-caption">{banner.title}</div>}
                </div>
              ))}
            </div>
            {banners.length > 1 && (
              <div className="banner-dots">
                {banners.map((banner, i) => (
                  <button
                    key={banner.id}
                    className={`banner-dot ${i === bannerIndex ? 'active' : ''}`}
                    onClick={() => setBannerIndex(i)}
                    aria-label={`Go to banner ${i + 1}`}
                  />
                ))}
              </div>
            )}
          </div>
        )}
        <div className="search-container">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} strokeWidth={2.5} />
        <input
          type="text"
          placeholder="Search for something delicious..."
          className="search-input"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      <div className="category-scroll">
        <div
          className={`category-chip ${selectedCategory === null ? 'active' : ''}`}
          onClick={() => setSelectedCategory(null)}
        >
          All Items
        </div>
        {categories.map(cat => (
          <div
            key={cat.key}
            className={`category-chip ${selectedCategory === cat.key ? 'active' : ''}`}
            onClick={() => setSelectedCategory(cat.key)}
          >
            {cat.name}
          </div>
        ))}
      </div>

      {filteredProducts.length === 0 ? (
        <div className="no-results">
          <Search size={64} className="no-results-icon" />
          <h3 className="no-results-title">No items found</h3>
          <p className="no-results-sub">Try searching for something else</p>
        </div>
      ) : (
        <div className="product-grid">
{filteredProducts.map(p => {
            const outOfStock = isOutOfStock(p);
            const discount = getDiscountPercent(p);
            return (
              <div key={p.id} className={`product-card ${outOfStock ? 'out-of-stock' : ''}`} onClick={() => setSelectedProduct(p)}>
                <div className="product-image-container">
                  <img src={p.image || 'https://placehold.co/400x400?text=No+Image'} className="product-image" />
                  {discount > 0 && <div className="discount-badge">{discount}% OFF</div>}
                  {outOfStock && <div className="out-of-stock-badge">Out of Stock</div>}
                </div>
              <div className="product-info">
                <div className="product-title">{p.name}</div>
                {branchEta(p.branchId) && (
                  <div className="delivery-eta">
                    <Clock size={13} strokeWidth={2.5} /> {branchEta(p.branchId)}
                  </div>
                )}
                <div className="product-price">
                  {p.mrp > 0 && p.mrp > p.price && <span className="mrp-price">₹{p.mrp}</span>}
                  ₹{p.price}
                </div>
                <button
                  className="add-btn"
                  disabled={outOfStock}
                  onClick={(e) => {
                    e.stopPropagation();
                    addToCart(p);
                  }}
                >
                  <Plus size={16} strokeWidth={3} /> {outOfStock ? 'Out of Stock' : 'Add'}
                </button>
              </div>
            </div>
            );
          })}
        </div>
      )}

      {totalItems > 0 && !isCartOpen && (
        <button className="cart-fab" onClick={() => setIsCartOpen(true)}>
          <div className="cart-fab-left">
            <div className="cart-fab-icon-wrap">
              <ShoppingBag size={22} strokeWidth={2.5} />
            </div>
            <div className="cart-fab-text">
              <div className="cart-fab-count">{totalItems} {totalItems === 1 ? 'item' : 'items'}</div>
              <div className="cart-fab-label">View Cart</div>
            </div>
          </div>
          <div className="cart-fab-right">
            <span className="cart-fab-price">₹{totalAmount}</span>
            <ChevronRight size={24} strokeWidth={3} className="cart-fab-arrow" />
          </div>
        </button>
      )}

      {isCartOpen && (
        <div className="modal-overlay" onClick={() => setIsCartOpen(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">Review Order</h2>
              <button className="close-btn" onClick={() => setIsCartOpen(false)}>
                <X size={24} strokeWidth={2.5} />
              </button>
            </div>

            {/* Items and address scroll together, so the total and button below stay on screen */}
            <div className="modal-scroll">
              <div className="cart-items-list">
                {cart.map(item => (
                  <div key={item.id} className="cart-item">
                    <img src={item.image || 'https://placehold.co/200x200?text=No+Image'} className="cart-item-img" />
                    <div className="cart-item-details">
                      <div className="cart-item-name">{item.name}</div>
                      <div className="cart-item-price">₹{item.price}</div>
                    </div>
                    <div className="qty-control">
                      <button onClick={() => updateQuantity(item.id, -1)} className="qty-btn"><Minus size={14} strokeWidth={3} /></button>
                      <span className="qty-value">{item.quantity}</span>
                      <button onClick={() => updateQuantity(item.id, 1)} className="qty-btn"><Plus size={14} strokeWidth={3} /></button>
                    </div>
                  </div>
                ))}
              </div>

              <DeliveryAddress
                customer={customer}
                branch={branch}
                selectedId={selectedAddress?.id ?? null}
                onSelect={setPickedAddressId}
                onForget={forgetCustomer}
                available={!!data.savedAddresses}
                verification={verification}
                branches={branches}
                newAddress={addedAddress}
                onSaveNewAddress={saveNewAddress}
                onRemoveNewAddress={removeNewAddress}
                whatsappNumber={whatsappNumber}
                onEditingChange={setEditingAddress}
              />
            </div>

            <div className="checkout-footer">
              {cartEta && (
                <div className="delivery-eta">
                  <Clock size={14} strokeWidth={2.5} /> Estimated delivery: {cartEta}
                </div>
              )}
              <div className="total-row">
                <span className="total-label">Grand Total</span>
                <span className="total-value">₹{totalAmount}</span>
              </div>
              <button
                className="whatsapp-btn"
                onClick={handleCheckout}
                disabled={editingAddress}
              >
                <Send size={22} strokeWidth={2.5} />
                {editingAddress ? 'Save the address first' : 'Confirm Order'}
              </button>
            </div>
          </div>
        </div>
      )}
      {selectedProduct && (
        <div className="modal-overlay" onClick={() => setSelectedProduct(null)}>
          <div className="modal-content product-detail-modal" onClick={e => e.stopPropagation()}>
            <button className="detail-close-btn" onClick={() => setSelectedProduct(null)}>
              <X size={24} strokeWidth={2.5} />
            </button>
            <div className="detail-image-container">
              <img src={selectedProduct.image || 'https://placehold.co/600x500?text=No+Image'} className="detail-image" />
            </div>
            <div className="detail-info">
              <div className="detail-header">
                <h2 className="detail-title">{selectedProduct.name}</h2>
                <div className="detail-price">
                  {selectedProduct.mrp > 0 && selectedProduct.mrp > selectedProduct.price && <span className="mrp-price">₹{selectedProduct.mrp}</span>}
                  ₹{selectedProduct.price}
                  {detailDiscount > 0 && <span className="discount-pill">{detailDiscount}% OFF</span>}
                </div>
              </div>
              {/* Its own full-width row: beside the price it was squeezed into a narrow column */}
              {branchEta(selectedProduct.branchId) && (
                <div className="delivery-eta detail-eta">
                  <Clock size={15} strokeWidth={2.5} /> Delivers in {branchEta(selectedProduct.branchId)}
                </div>
              )}
              <p className="detail-description">
                {selectedProduct.description || "No description available for this item. It's freshly prepared and ready for your order!"}
              </p>

              <div className="detail-actions">
                <button
                  className="detail-add-btn"
                  disabled={isOutOfStock(selectedProduct)}
                  onClick={() => {
                    addToCart(selectedProduct);
                    setSelectedProduct(null);
                  }}
                >
                  {isOutOfStock(selectedProduct) ? 'Out of Stock' : `Add to Cart — ₹${selectedProduct.price}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {addressOpen && !pickerOpen && !isCartOpen && (
        <div className="modal-overlay" onClick={closeAddress}>
          <div className="modal-content address-prompt" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">Delivery address</h2>
              <button className="close-btn" onClick={closeAddress} aria-label="Close">
                <X size={24} strokeWidth={2.5} />
              </button>
            </div>
            <div className="modal-scroll">
              <DeliveryAddress
                customer={customer}
                branch={branch}
                selectedId={selectedAddress?.id ?? null}
                onSelect={setPickedAddressId}
                onForget={forgetCustomer}
                available={addressesAvailable}
                verification={verification}
                branches={branches}
                newAddress={addedAddress}
                onSaveNewAddress={saveNewAddress}
                onRemoveNewAddress={removeNewAddress}
                whatsappNumber={whatsappNumber}
              />
            </div>
            {customer || selectedAddress ? (
              <button type="button" className="address-continue" onClick={closeAddress}>
                <ShoppingBag size={18} /> Continue shopping <ChevronRight size={18} strokeWidth={3} />
              </button>
            ) : (
              <button type="button" className="address-skip" onClick={closeAddress}>Skip for now</button>
            )}
          </div>
        </div>
      )}

      {pickerOpen && branches.length > 1 && (
        <BranchPicker
          branches={branches}
          selectedId={branchId}
          onSelect={chooseBranch}
          onClose={branchId ? () => setPickerOpen(false) : null}
        />
      )}

      {showLaunchMessage && (
        <div className="modal-overlay" onClick={() => setShowLaunchMessage(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">Coming Soon 🚀</h2>
              <button className="close-btn" onClick={() => setShowLaunchMessage(false)}>
                <X size={24} strokeWidth={2.5} />
              </button>
            </div>
            <div style={{ padding: '1rem 0', textAlign: 'center' }}>
              <p style={{ fontSize: '1.125rem', lineHeight: '1.7', color: 'var(--text-muted)', marginBottom: '2rem' }}>
                {data?.launchedMessage || "We're currently preparing for launch! 🚀"}
              </p>
              <button
                className="whatsapp-btn"
                style={{ background: 'var(--text)', boxShadow: '0 10px 20px rgba(15,23,42,0.2)' }}
                onClick={() => setShowLaunchMessage(false)}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
      </div> {/* end of .container */}
    </div>
  );
}

export default App;
