const { Product, Category, Branch, sequelize } = require('../models');
const { Op } = require('sequelize');
const { getTenantConfig } = require('../utils/tenantHelpers');
const { syncProductToMeta } = require('../services/whatsappService');
const { parsePricePerKg, parseLooseStockKg, kgToGrams, formatGrams } = require('../utils/weightSale');
const { applySaleChannel } = require('../utils/saleChannel');
const { canUseBranch } = require('../utils/branchAccess');
const fs = require('fs');
const csv = require('csv-parser');

/**
 * Turns the form's pricePerKg and looseStockKg into the stored columns, in place. A field that wasn't
 * sent is left alone. Returns an error message, or null.
 */
const readWeightFields = (data) => {
    delete data.looseStockGrams;
    if (data.pricePerKg !== undefined) {
        const { value, error } = parsePricePerKg(data.pricePerKg);
        if (error) return error;
        data.pricePerKg = value;
    }
    if (data.looseStockKg !== undefined) {
        const { value, error } = parseLooseStockKg(data.looseStockKg);
        if (error) return error;
        data.looseStockGrams = value;
        delete data.looseStockKg;
    }
    return null;
};

/** The product in the URL, or null when it isn't one this login can see */
const findOwnProduct = async (req) => Product.findOne({ where: await req.getScope({ id: req.params.id }) });

const getAllProducts = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;
        const { search, categoryId, stockStatus, sortBy, sortOrder } = req.query;

        const where = await req.getScope();

        const order = [];
        if (sortBy === 'priority') {
            order.push(['priority', sortOrder === 'ASC' ? 'ASC' : 'DESC']);
        }
        order.push(['createdAt', 'DESC']);

        if (search) {
            where.name = { [Op.iLike]: `%${search}%` };
        }
        if (categoryId) {
            where.categoryId = categoryId;
        }
        if (stockStatus) {
            // Stock status is about packs, which offline products don't have
            where.isOffline = false;
            if (stockStatus === 'in_stock') {
                where.stock = { [Op.gt]: 10 };
            } else if (stockStatus === 'low_stock') {
                where.stock = { [Op.and]: [{ [Op.gt]: 0 }, { [Op.lte]: 10 }] };
            } else if (stockStatus === 'out_of_stock') {
                where.stock = 0;
            }
        }

        const { count, rows } = await Product.findAndCountAll({
            where,
            include: [{ model: Category, as: 'category' }],
            limit,
            offset,
            order
        });

        res.json({
            data: rows,
            total: count,
            page,
            totalPages: Math.ceil(count / limit)
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const getBasicProducts = async (req, res) => {
    try {
        const { search, categoryId, branchId, includeOffline } = req.query;
        const where = await req.getScope();

        // getScope only narrows to a branch for tenants; let a superadmin pick one too
        if (req.user.role === 'superadmin' && branchId) where.branchId = branchId;

        if (search) {
            where.name = { [Op.iLike]: `%${search}%` };
        }
        if (categoryId) {
            where.categoryId = categoryId;
        }

        // Offline products have no price per piece, so only screens that can sell by weight ask for them
        if (includeOffline !== 'true') where.isOffline = false;

        const products = await Product.findAll({
            where,
            // image, mrp and category let the admin pick products from a catalog-style grid
            attributes: ['id', 'name', 'price', 'mrp', 'stock', 'image', 'categoryId', 'pricePerKg', 'looseStockGrams', 'isOffline'],
            include: [{ model: Category, as: 'category', attributes: ['id', 'name'] }],
            order: [['name', 'ASC']],
            limit: 200
        });

        res.json(products);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const createProduct = async (req, res) => {
    const data = { ...req.body };
    if (req.user.role === 'branch') data.branchId = req.user.branchId;

    if (req.file) {
        data.image = `${req.protocol}://${req.get('host')}/uploads/products/${req.file.filename}`;
    }

    if (data.price) data.price = parseFloat(data.price);
    if (data.mrp !== undefined) data.mrp = data.mrp === '' ? null : parseFloat(data.mrp);
    if (data.stock) data.stock = parseInt(data.stock);
    if (data.priority !== undefined) data.priority = parseInt(data.priority) || 0;
    const fieldError = readWeightFields(data) || applySaleChannel(data);
    if (fieldError) return res.status(400).json({ error: fieldError });

    if (!data.retailerId) {
        data.retailerId = `wstore_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    }

    try {
        if (data.branchId && !await canUseBranch(req.user, data.branchId)) {
            return res.status(403).json({ error: 'Access denied' });
        }
        const item = await Product.create(data);

        // Auto-sync to Meta Catalog
        try {
            const tenantId = req.user.tenantId || (await Branch.findByPk(item.branchId))?.tenantId;
            const config = await getTenantConfig(tenantId);
            if (config.catalogId && !item.isOffline) {
                await syncProductToMeta(item, config);
            }
        } catch (syncError) {
            console.error("Meta auto-sync failed:", syncError.message);
        }

        res.json(item);
    } catch (e) {
        res.status(400).json({ error: e.message });
    }
};

const updateProduct = async (req, res) => {
    try {
        const item = await findOwnProduct(req);
        if (!item) return res.status(404).json({ error: 'Product not found' });

        const data = { ...req.body };
        delete data.id;
        // Moving a product to another branch is only allowed between branches this login can use
        if (data.branchId !== undefined && String(data.branchId) !== String(item.branchId)
            && !await canUseBranch(req.user, data.branchId)) {
            return res.status(403).json({ error: 'Access denied' });
        }
        if (req.file) {
            data.image = `${req.protocol}://${req.get('host')}/uploads/products/${req.file.filename}`;
        }

        if (data.price) data.price = parseFloat(data.price);
        if (data.mrp !== undefined) data.mrp = data.mrp === '' ? null : parseFloat(data.mrp);
        if (data.stock !== undefined) data.stock = parseInt(data.stock);
        const fieldError = readWeightFields(data) || applySaleChannel(data, item);
        if (fieldError) return res.status(400).json({ error: fieldError });

        if (data.priority !== undefined) {
            const newPriority = parseInt(data.priority) || 0;
            const oldPriority = item.priority || 0;

            if (newPriority !== oldPriority) {
                const scopeWhere = await req.getScope();
                // Shift priorities to accommodate the new position
                if (newPriority < oldPriority) {
                    // Moving UP (e.g. from 5 to 2) -> Increment everything between 2 and 4
                    await Product.increment('priority', {
                        where: {
                            ...scopeWhere,
                            priority: { [Op.between]: [newPriority, oldPriority - 1] },
                            id: { [Op.ne]: item.id }
                        }
                    });
                } else {
                    // Moving DOWN (e.g. from 2 to 5) -> Decrement everything between 3 and 5
                    await Product.decrement('priority', {
                        where: {
                            ...scopeWhere,
                            priority: { [Op.between]: [oldPriority + 1, newPriority] },
                            id: { [Op.ne]: item.id }
                        }
                    });
                }
            }
            data.priority = newPriority;
        }

        const wasOffline = item.isOffline;
        await item.update(data);

        // Auto-sync update to Meta Catalog
        try {
            const tenantId = req.user.tenantId || (await Branch.findByPk(item.branchId))?.tenantId;
            const config = await getTenantConfig(tenantId);
            // A product that has just gone offline is synced once more, as out of stock
            if (config.catalogId && !(wasOffline && item.isOffline)) {
                await syncProductToMeta(item, config);
            }
        } catch (syncError) {
            console.error("Meta auto-sync failed (update):", syncError.message);
        }

        res.json(item);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

/**
 * Adds to or takes from a product's loose stock: { action: 'add' | 'deduct', kg }. Works on the current
 * level in the database, so a sale made while the Inventory page was open isn't overwritten.
 */
const adjustLooseStock = async (req, res) => {
    try {
        const { action, kg } = req.body || {};
        const grams = kgToGrams(kg);
        if (!['add', 'deduct'].includes(action)) return res.status(400).json({ error: 'action must be add or deduct' });
        if (!grams) return res.status(400).json({ error: 'Enter a weight in kg above 0, with up to 3 decimals' });

        const where = await req.getScope({ id: req.params.id });
        const result = await sequelize.transaction(async (transaction) => {
            const item = await Product.findOne({ where, lock: transaction.LOCK.UPDATE, transaction });
            if (!item) return { status: 404, error: 'Product not found' };
            const current = item.looseStockGrams ?? 0;
            const next = action === 'add' ? current + grams : current - grams;
            if (next < 0) return { status: 409, error: `Only ${formatGrams(current)} of offline stock is left` };
            await item.update({ looseStockGrams: next }, { transaction });
            return { item };
        });
        if (result.error) return res.status(result.status).json({ error: result.error });
        res.json(result.item);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const deleteProduct = async (req, res) => {
    try {
        const item = await findOwnProduct(req);
        if (!item) return res.status(404).json({ error: 'Product not found' });

        await item.destroy();
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const bulkUploadProducts = async (req, res) => {
    const csvFile = req.files?.file?.[0];
    const imageFiles = req.files?.images || [];

    if (!csvFile) return res.status(400).json({ error: 'No CSV file uploaded' });

    const products = [];
    const results = {
        success: 0,
        failed: 0,
        errors: []
    };

    const branchId = req.user.role === 'branch' ? req.user.branchId : req.body.branchId;
    if (!branchId && req.user.role !== 'superadmin') {
        return res.status(400).json({ error: 'Branch ID is required' });
    }
    if (branchId && !await canUseBranch(req.user, branchId)) {
        return res.status(403).json({ error: 'Access denied' });
    }

    // 1. Map uploaded local images
    const imageMap = {};
    for (const file of imageFiles) {
        imageMap[file.originalname] = `${req.protocol}://${req.get('host')}/uploads/${file.filename}`;
    }

    // 2. Parse CSV and create products
    fs.createReadStream(csvFile.path)
        .pipe(csv())
        .on('data', (data) => products.push(data))
        .on('end', async () => {
            const tenantId = req.user.tenantId;
            const config = await getTenantConfig(tenantId);

            for (const p of products) {
                try {
                    // Match image from map if image_file is provided, otherwise fallback to image URL column
                    const imageUrl = imageMap[p.image_file] || p.image || '';

                    const productData = {
                        name: p.name,
                        price: parseFloat(p.price),
                        description: p.description || '',
                        stock: parseInt(p.stock) || 0,
                        categoryId: parseInt(p.categoryId) || null,
                        retailerId: p.retailerId || `wstore_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
                        priority: parseInt(p.priority) || 0,
                        branchId: branchId || p.branchId,
                        image: imageUrl
                    };

                    if (!productData.name || isNaN(productData.price)) {
                        throw new Error(`Invalid name or price for product: ${p.name}`);
                    }

                    const item = await Product.create(productData);

                    // Sync to Meta if config exists
                    if (config && config.catalogId) {
                        try {
                            await syncProductToMeta(item, config);
                        } catch (syncError) {
                            console.error(`Meta sync failed for bulk item ${item.name}:`, syncError.message);
                        }
                    }

                    results.success++;
                } catch (e) {
                    results.failed++;
                    results.errors.push({ name: p.name, error: e.message });
                }
            }

            // Cleanup the CSV file
            fs.unlinkSync(csvFile.path);

            res.json(results);
        });
};

const getProductMetaStatusController = async (req, res) => {
    try {
        const item = await findOwnProduct(req);
        if (!item) return res.status(404).json({ error: 'Product not found' });

        const tenantId = req.user.tenantId || (await Branch.findByPk(item.branchId))?.tenantId;
        const config = await getTenantConfig(tenantId);
        
        if (!config.catalogId) {
            return res.status(400).json({ error: 'Meta Catalog not configured for this tenant' });
        }

        const { getProductMetaStatus } = require('../services/whatsappService');
        const status = await getProductMetaStatus(item.retailerId, config);
        
        res.json(status || { message: 'Product not found in Meta Catalog' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

module.exports = {
    getAllProducts,
    getBasicProducts,
    createProduct,
    updateProduct,
    adjustLooseStock,
    deleteProduct,
    bulkUploadProducts,
    getProductMetaStatusController
};
