const BASE_URL = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL}/api/admin`
  : '/api/admin';

export const API_ENDPOINTS = {
  LOGIN: `${BASE_URL}/login`,
  TENANTS: `${BASE_URL}/tenants`,
  BRANCHES: `${BASE_URL}/branches`,
  SUPPORT_REQUESTS: `${BASE_URL}/support-requests`,
  CATEGORIES: `${BASE_URL}/categories`,
  PRODUCTS: `${BASE_URL}/products`,
  PRODUCTS_BASIC: `${BASE_URL}/products/basic`,
  ORDERS: `${BASE_URL}/orders`,
  CUSTOMERS: `${BASE_URL}/customers`,
  ANALYTICS: `${BASE_URL}/analytics`,
  ANALYTICS_ACTIVITY: `${BASE_URL}/analytics/activity`,
  BROADCAST: `${BASE_URL}/customers/broadcast`,
  FCM_REGISTER: `${BASE_URL}/fcm/register`,
  FCM_UNREGISTER: `${BASE_URL}/fcm/unregister`,
  NOTIFICATIONS: `${BASE_URL}/notifications`,
  NOTIFICATIONS_READ: `${BASE_URL}/notifications/read`,
  PRODUCT_SALES: `${BASE_URL}/product-sales`,
  OFFERS: `${BASE_URL}/offers`,
  BANNERS: `${BASE_URL}/banners`,
  WHATSAPP_SETTINGS: `${BASE_URL}/tenants/me/whatsapp-settings`,
  CHANGE_PASSWORD: `${BASE_URL}/change-password`,
  GLOBAL_CONFIGS: `${BASE_URL}/global-configs`,
  REGISTRATION_PAYMENT: '/api/payments/registration', // Note: This is not under /api/admin
  REGISTRATION_STATUS: (id) => `${BASE_URL}/tenants/${id}/registration-status`,
  DELIVERY_BOYS: `${BASE_URL}/delivery-boys`,
  BRANCH_LOGS: (id) => `${BASE_URL}/branches/${id}/logs`,
  BRANCH_CUSTOMER_MAP: (id) => `${BASE_URL}/branches/${id}/customer-map`,
  OFFER_BROADCAST: `${BASE_URL}/offers/broadcast`,
};

export const getHeaders = () => {
  const token = localStorage.getItem('adminToken');

  // Check if token is expired or missing — redirect to login immediately
  if (token) {
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (payload.exp * 1000 < Date.now()) {
        localStorage.removeItem('adminToken');
        localStorage.removeItem('adminName');
        localStorage.removeItem('adminRole');
        location.href = '/admin/login';
        return {};
      }
    } catch {
      localStorage.removeItem('adminToken');
      localStorage.removeItem('adminName');
      localStorage.removeItem('adminRole');
      location.href = '/admin/login';
      return {};
    }
  } else {
    location.href = '/admin/login';
    return {};
  }

  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };
};
