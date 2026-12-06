// Shared presentation rules for customer activity logs (Dashboard "Live Activity" card + Live Activity page).
import { ShoppingBag, ShoppingCart, Search, Phone, MousePointer2, BarChart as BarIcon, Clock, MapPin, LayoutGrid, XCircle, MessageCircle } from 'lucide-react';

export const formatActivity = (log) => {
    const details = log?.details || {};
    const actionType = log?.actionType || '';
    switch (actionType) {
        case 'PRODUCT_VIEWED':
            return { icon: MousePointer2, text: `Viewed product: ${details.productName || 'Unknown'}`, color: '#6366f1' };
        case 'SEARCHED':
            return { icon: Search, text: `Searched for: "${details.query || ''}"`, color: '#f59e0b' };
        case 'ADDED_TO_CART':
            return { icon: ShoppingBag, text: `Added to cart: ${details.productName || 'Unknown'}`, color: '#10b981' };
        case 'CART_VIEWED':
            return { icon: ShoppingBag, text: 'Viewed cart', color: '#10b981' };
        case 'CHECKOUT':
        case 'CHECKOUT_STARTED':
            return { icon: ShoppingCart, text: 'Started checkout process', color: '#ef4444' };
        case 'ADDRESS_PROVIDED':
            return { icon: MapPin, text: 'Shared a delivery address', color: '#0ea5e9' };
        case 'CATEGORY_VIEWED':
            return { icon: BarIcon, text: `Browsed category: ${details.categoryName || 'Unknown'}`, color: '#38bdf8' };
        case 'MENU_VIEWED':
        case 'SHOP_VIEWED':
            return { icon: LayoutGrid, text: 'Opened the shop menu', color: '#6366f1' };
        case 'ORDER_CANCELLED':
            return { icon: XCircle, text: 'Cancelled an order', color: '#ef4444' };
        case 'SUPPORT_REQUEST':
            return { icon: Phone, text: 'Asked for support', color: '#8b5cf6' };
        case 'SUPPORT_REPLY':
            return { icon: MessageCircle, text: 'Support replied', color: '#8b5cf6' };
        default: {
            const label = actionType.replace(/_/g, ' ').toLowerCase();
            return { icon: Clock, text: label ? label[0].toUpperCase() + label.slice(1) : 'Activity', color: 'var(--text-muted)' };
        }
    }
};

const toDate = (value) => {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
};

// 12-hour clock, e.g. "7:05 PM".
export const formatActivityTime = (value) => {
    const d = toDate(value);
    return d ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) : '';
};

// Day heading for grouping: "Today", "Yesterday" or e.g. "Sat, 5 Dec 2026".
export const formatActivityDay = (value, now = new Date()) => {
    const d = toDate(value);
    if (!d) return '';
    const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diffDays = Math.round((startOf(now) - startOf(d)) / 86400000);
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};
