const { Tenant, Branch, Product, Category, Banner, CustomerAddress } = require('../../models');
const catalogAccess = require('../../services/catalogAccess');
const linkRequests = require('../../services/catalogLinkRequests');
const { toCatalogAddress } = require('../../utils/savedAddress');
const { getLaunchStatus } = require('../../services/launchService');

/**
 * Fetches the public catalog for a tenant by their username
 */
const getPublicCatalog = async (req, res) => {
    try {
        const { username } = req.params;

        // 1. Fetch Tenant
        const tenant = await Tenant.findOne({
            where: { username, isActive: true },
            attributes: ['id', 'name', 'username', 'whatsappSettings']
        });

        if (!tenant) {
            return res.status(404).json({ error: 'Store not found' });
        }

        // 2. Fetch all Branches for this tenant
        const branches = await Branch.findAll({
            where: { tenantId: tenant.id },
            // location and radius let the web catalog suggest the branch that delivers to the visitor
            // deliveryTimeMinutes is the branch's estimated delivery time shown on products and the cart
            attributes: ['id', 'name', 'address', 'latitude', 'longitude', 'deliveryRadius', 'openingTime', 'closingTime', 'deliveryTimeMinutes'],
            order: [['name', 'ASC']]
        });

        const branchIds = branches.map(b => b.id);

        // 3. Fetch Categories across all branches
        const categories = await Category.findAll({
            where: { branchId: branchIds },
            attributes: ['id', 'name', 'branchId'],
            order: [['name', 'ASC']]
        });

        // 4. Fetch Products across all branches
        const products = await Product.findAll({
            where: { branchId: branchIds, isOffline: false },
            // Selling by weight is for counter sales only, so it stays out of the public catalog
            attributes: { exclude: ['pricePerKg', 'looseStockGrams', 'isOffline'] },
            include: [{ 
                model: Category, 
                as: 'category', 
                attributes: ['name'] 
            }],
            order: [['priority', 'ASC'], ['name', 'ASC']]
        });

        // 5. Fetch active banners across all branches
        const banners = await Banner.findAll({
            where: { branchId: branchIds, isActive: true },
            attributes: ['id', 'title', 'image', 'sortOrder', 'branchId'],
            order: [['sortOrder', 'ASC'], ['createdAt', 'DESC']]
        });

        // 6. Build response
        const launch = await getLaunchStatus();
        res.json({
            // Whether the WhatsApp menu offers a personal link that shows saved addresses
            savedAddresses: catalogAccess.isEnabled(),
            launched: launch.launched,
            launchedMessage: launch.message,
            tenant: {
                name: tenant.name,
                username: tenant.username,
                branding: {
                    logo: tenant.whatsappSettings?.logo || null,
                    primaryColor: tenant.whatsappSettings?.primaryColor || '#000000'
                },
                whatsappSettings: {
                    phone: tenant.whatsappSettings?.phone || null
                }
            },
            branches,
            categories,
            products,
            banners
        });
    } catch (error) {
        console.error('Public Catalog Error:', error);
        res.status(500).json({ error: 'Failed to fetch catalog' });
    }
};

const MAX_ADDRESSES = 9;

/**
 * The saved addresses of the customer a catalog key was issued to, plus a renewed key
 * (the 90 days restart on every visit). The phone number comes only from the signed key.
 */
const getMyAddresses = async (req, res) => {
    try {
        res.set('Cache-Control', 'no-store');
        const tenant = await Tenant.findOne({
            where: { username: req.params.username, isActive: true },
            attributes: ['id']
        });
        if (!tenant) return res.status(404).json({ error: 'Store not found' });

        const key = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
        const phone = catalogAccess.verifyCatalogKey(key, tenant.id);
        if (!phone) return res.status(401).json({ error: 'Open the catalog from WhatsApp again' });

        const saved = await CustomerAddress.findAll({
            where: { customerPhone: phone },
            order: [['updatedAt', 'DESC']]
        });

        res.json({
            key: catalogAccess.issueCatalogKey({ tenantId: tenant.id, phone }),
            phoneHint: phone.slice(-4),
            addresses: saved.map(toCatalogAddress).filter(Boolean).slice(0, MAX_ADDRESSES)
        });
    } catch (error) {
        console.error('Catalog Addresses Error:', error);
        res.status(500).json({ error: 'Failed to fetch saved addresses' });
    }
};

const activeTenant = (username) => Tenant.findOne({ where: { username, isActive: true }, attributes: ['id'] });

/** "Use my saved addresses": a code for the visitor to send from their own WhatsApp. */
const createLinkRequest = async (req, res) => {
    try {
        res.set('Cache-Control', 'no-store');
        const tenant = await activeTenant(req.params.username);
        if (!tenant || !catalogAccess.isEnabled()) return res.status(404).json({ error: 'Not available' });

        const request = linkRequests.create(tenant.id);
        if (!request) return res.status(429).json({ error: 'Too many requests, please try again shortly' });
        res.status(201).json(request);
    } catch (error) {
        console.error('Catalog Link Request Error:', error);
        res.status(500).json({ error: 'Could not start verification' });
    }
};

/** Polled by the browser that made the request; hands over a catalog key once WhatsApp confirms. */
const checkLinkRequest = async (req, res) => {
    try {
        res.set('Cache-Control', 'no-store');
        const tenant = await activeTenant(req.params.username);
        if (!tenant || !catalogAccess.isEnabled()) return res.status(404).json({ error: 'Not available' });

        const result = linkRequests.collect(req.body?.pollToken, tenant.id);
        if (result.status !== 'approved') return res.json({ status: result.status });
        res.json({ status: 'approved', key: catalogAccess.issueCatalogKey({ tenantId: tenant.id, phone: result.phone }) });
    } catch (error) {
        console.error('Catalog Link Status Error:', error);
        res.status(500).json({ error: 'Could not check verification' });
    }
};

module.exports = {
    getPublicCatalog,
    getMyAddresses,
    createLinkRequest,
    checkLinkRequest
};
