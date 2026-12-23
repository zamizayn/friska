import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TrendingUp, ShoppingBag, Scale, IndianRupee, Calendar, FileText, RotateCcw } from 'lucide-react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { format } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { API_ENDPOINTS, getHeaders } from '../apiConfig';
import { formatGrams } from '../weightSale';
import { downloadFile } from '../downloadFile';
import OrderSummaryCards from '../components/OrderSummaryCards';

// What each sale type shows: everything, packs only, or weighed sales only
const SALE_TYPES = [['all', 'All'], ['packed', 'Packed'], ['weight', 'By weight']];
const rupees = (amount) => `₹${Math.round(amount).toLocaleString()}`;

export default function ProductSales() {
    const role = localStorage.getItem('adminRole');
    const [salesData, setSalesData] = useState([]);
    const [orderSummary, setOrderSummary] = useState(null);
    const [summaryError, setSummaryError] = useState(false);
    const latestRequest = useRef(0);
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState('');
    const [products, setProducts] = useState([]);
    const [tenants, setTenants] = useState([]);
    const [branches, setBranches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedProductId, setSelectedProductId] = useState('all');
    const [saleType, setSaleType] = useState('all');
    const [selectedTenantId, setSelectedTenantId] = useState('');
    // The branch picked at the top of the admin
    const openingBranchId = role === 'superadmin' ? '' : localStorage.getItem('selectedBranchId') || '';
    const [selectedBranchId, setSelectedBranchId] = useState(openingBranchId);
    const today = new Date().toLocaleDateString('en-CA');
    const [startDate, setStartDate] = useState(today);
    const [endDate, setEndDate] = useState(today);
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;
    
    const navigate = useNavigate();

    const fetchTenants = async () => {
        if (role !== 'superadmin') return;
        try {
            const res = await fetch(API_ENDPOINTS.TENANTS, { headers: getHeaders() });
            const data = await res.json();
            setTenants(Array.isArray(data) ? data : []);
        } catch (e) { console.error(e); }
    };

    const fetchBranchesList = async (tId) => {
        try {
            let url = API_ENDPOINTS.BRANCHES;
            if (tId) url += `?tenantId=${tId}`;
            const res = await fetch(url, { headers: getHeaders() });
            const data = await res.json();
            setBranches(Array.isArray(data) ? data : []);
        } catch (e) { console.error(e); }
    };

    const filterParams = (extra = {}) => new URLSearchParams(Object.entries({
        tenantId: selectedTenantId, branchId: selectedBranchId, startDate, endDate, ...extra
    }).filter(([, value]) => value));

    // What the page shows, as a PDF: the same dates, branch, sale type and product
    const exportPdf = async () => {
        setExporting(true);
        setExportError('');
        try {
            const params = filterParams({ saleType, productId: selectedProductId === 'all' ? '' : selectedProductId });
            const res = await fetch(`${API_ENDPOINTS.PRODUCT_SALES}/export/pdf?${params}`, { headers: getHeaders() });
            if (res.status === 401) return navigate('/login');
            if (!res.ok) throw new Error(`Export failed with status ${res.status}`);
            downloadFile(await res.blob(), `product_sales_${startDate || 'all'}_${endDate || 'all'}.pdf`);
        } catch (e) {
            console.error('Product sales PDF export failed:', e);
            setExportError('Could not export the PDF. Please try again.');
        } finally {
            setExporting(false);
        }
    };

    // The order cards from the Orders page, for the same dates and branch as the product sales
    const fetchOrderSummary = async (params, isLatest) => {
        let summary = null;
        try {
            const res = await fetch(`${API_ENDPOINTS.ORDERS}/summary?${params}`, { headers: getHeaders() });
            if (res.ok) summary = await res.json();
        } catch (e) {
            console.error('Failed to fetch order totals:', e);
        }
        if (!isLatest()) return;
        setOrderSummary(summary);
        setSummaryError(!summary);
    };

    const fetchSalesData = async () => {
        // Answers can arrive out of order when the filters change quickly; only the last one counts
        const request = ++latestRequest.current;
        const isLatest = () => request === latestRequest.current;
        const params = filterParams();

        setLoading(true);
        fetchOrderSummary(params, isLatest);
        try {
            const res = await fetch(`${API_ENDPOINTS.PRODUCT_SALES}?${params}`, { headers: getHeaders() });
            if (res.status === 401) return navigate('/login');

            const data = await res.json();
            if (isLatest()) setSalesData(Array.isArray(data) ? data : []);
        } catch (e) {
            console.error('Failed to fetch product sales:', e);
        } finally {
            if (isLatest()) setLoading(false);
        }
    };

    const fetchProductsForFilter = async () => {
        try {
            let url = `${API_ENDPOINTS.PRODUCTS_BASIC}?includeOffline=true&`;
            if (selectedTenantId) url += `tenantId=${selectedTenantId}&`;
            if (selectedBranchId) url += `branchId=${selectedBranchId}&`;
            const res = await fetch(url, { headers: getHeaders() });
            const data = await res.json();
            setProducts(data || []);
        } catch (e) {
            console.error('Failed to fetch products list:', e);
        }
    };

    useEffect(() => {
        if (role === 'superadmin') fetchTenants();
        if (role === 'tenant') fetchBranchesList();
    }, [role]);

    useEffect(() => {
        setCurrentPage(1);
        fetchSalesData();
        fetchProductsForFilter();
    }, [startDate, endDate, selectedTenantId, selectedBranchId]);

    const selectTenant = (tenantId) => {
        setSelectedTenantId(tenantId);
        setSelectedBranchId('');
        fetchBranchesList(tenantId);
    };

    const filtersChanged = selectedTenantId !== '' || selectedBranchId !== openingBranchId || startDate !== today || endDate !== today;
    const resetFilters = () => {
        if (selectedTenantId) selectTenant('');
        setSelectedBranchId(openingBranchId);
        setStartDate(today);
        setEndDate(today);
    };

    const showPacks = saleType !== 'weight';
    const showWeight = saleType !== 'packed';
    // The sale type decides which revenue counts, so the ranking, shares and charts all follow it
    const typedData = salesData
        .map(p => ({
            ...p,
            shownRevenue: (showPacks ? p.packRevenue : 0) + (showWeight ? p.weightRevenue : 0)
        }))
        .filter(p => saleType !== 'weight' || p.pricePerKg != null || p.totalGrams > 0)
        .sort((a, b) => b.shownRevenue - a.shownRevenue);

    const filteredData = typedData.filter(p =>
        selectedProductId === 'all' || String(p.id) === String(selectedProductId)
    );

    // Pagination Logic
    const totalPages = Math.ceil(filteredData.length / itemsPerPage);
    const paginatedData = filteredData.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    const topProducts = typedData.slice(0, 10).filter(p => p.shownRevenue > 0);
    const sum = (key) => typedData.reduce((acc, p) => acc + (p[key] || 0), 0);
    const totalRevenue = sum('shownRevenue');
    const totalPacks = sum('totalQuantity');
    const totalGrams = sum('totalGrams');
    const share = (p) => totalRevenue > 0 ? Math.round((p.shownRevenue / totalRevenue) * 100) : 0;
    const averages = [
        showPacks && `${rupees(totalPacks > 0 ? sum('packRevenue') / totalPacks : 0)} per pack`,
        showWeight && `${rupees(totalGrams > 0 ? sum('weightRevenue') / (totalGrams / 1000) : 0)} per kg`
    ].filter(Boolean);
    const columnCount = 4 + (showPacks ? 1 : 0) + (showWeight ? 1 : 0) + (saleType === 'all' ? 2 : 0);

    const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

    return (
        <div className="dashboard-content">
            <header className="top-header">
                <div>
                    <h1>Product Sales Analytics</h1>
                    <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginTop: '4px' }}>Track performance and revenue per product</p>
                </div>
                <button className="btn-outline" onClick={exportPdf} disabled={exporting}>
                    <FileText size={18} /> {exporting ? 'Exporting...' : 'Export PDF'}
                </button>
            </header>
            {exportError && (
                <p role="alert" style={{ fontSize: '13px', color: '#b91c1c', marginBottom: '16px' }}>{exportError}</p>
            )}

            {/* Same filter bar as the Orders page. Results update as soon as a filter changes. */}
            <div className="white-card" style={{ marginBottom: '32px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '20px', alignItems: 'flex-end' }}>
                    {role === 'superadmin' && (
                        <div className="input-group" style={{ marginBottom: 0 }}>
                            <label htmlFor="sales-tenant">Tenant</label>
                            <select id="sales-tenant" value={selectedTenantId} onChange={e => selectTenant(e.target.value)}>
                                <option value="">All Tenants</option>
                                {tenants.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                            </select>
                        </div>
                    )}
                    {(role === 'superadmin' || role === 'tenant') && (
                        <div className="input-group" style={{ marginBottom: 0 }}>
                            <label htmlFor="sales-branch">Branch</label>
                            <select id="sales-branch" value={selectedBranchId} onChange={e => setSelectedBranchId(e.target.value)}>
                                <option value="">All Branches</option>
                                {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                            </select>
                        </div>
                    )}
                    {[
                        { id: 'sales-from', label: 'From Date', value: startDate, onPick: setStartDate, placeholder: 'Start Date' },
                        { id: 'sales-to', label: 'To Date', value: endDate, onPick: setEndDate, placeholder: 'End Date' }
                    ].map(({ id, label, value, onPick, placeholder }) => (
                        <div key={id} className="input-group" style={{ marginBottom: 0 }}>
                            <label htmlFor={id}>{label}</label>
                            <div className="input-with-icon">
                                <Calendar size={16} className="field-icon" />
                                <DatePicker
                                    id={id}
                                    selected={value ? new Date(value) : null}
                                    onChange={date => onPick(date ? format(date, 'yyyy-MM-dd') : '')}
                                    placeholderText={placeholder}
                                    className="custom-datepicker"
                                    dateFormat="yyyy-MM-dd"
                                    isClearable
                                />
                            </div>
                        </div>
                    ))}
                    <div>
                        <button className="btn-outline" style={{ width: '100%', height: '45px', justifyContent: 'center', color: 'var(--danger)', borderColor: 'var(--danger)', opacity: filtersChanged ? 1 : 0.5 }} onClick={resetFilters} disabled={!filtersChanged}>
                            <RotateCcw size={16} /> Reset
                        </button>
                    </div>
                </div>
            </div>

            <div className="stats-overview-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '20px', marginBottom: '32px' }}>
                <div className="white-card stat-mini">
                    <div className="stat-icon-box" style={{ background: '#e0e7ff', color: '#6366f1' }}><IndianRupee size={20} /></div>
                    <div>
                        <label>Total Revenue</label>
                        <div className="value">{rupees(totalRevenue)}</div>
                    </div>
                </div>
                {showPacks && (
                    <div className="white-card stat-mini">
                        <div className="stat-icon-box" style={{ background: '#dcfce7', color: '#10b981' }}><ShoppingBag size={20} /></div>
                        <div>
                            <label>Packs Sold</label>
                            <div className="value">{totalPacks.toLocaleString()}</div>
                        </div>
                    </div>
                )}
                {showWeight && (
                    <div className="white-card stat-mini">
                        <div className="stat-icon-box" style={{ background: '#fff7ed', color: '#c2410c' }}><Scale size={20} /></div>
                        <div>
                            <label>Weight Sold</label>
                            <div className="value">{formatGrams(totalGrams)}</div>
                        </div>
                    </div>
                )}
                <div className="white-card stat-mini">
                    <div className="stat-icon-box" style={{ background: '#fef3c7', color: '#f59e0b' }}><TrendingUp size={20} /></div>
                    <div>
                        <label>Avg. Price</label>
                        {averages.map(text => <div key={text} className="value" style={averages.length > 1 ? { fontSize: '16px' } : undefined}>{text}</div>)}
                    </div>
                </div>
            </div>

            <h3 style={{ fontSize: '18px' }}>Orders</h3>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '2px 0 16px' }}>Every order for the dates and branch above, as on the Orders page</p>
            {summaryError && (
                <p role="alert" style={{ fontSize: '13px', color: '#b91c1c', marginBottom: '16px' }}>
                    Could not load the order totals. <button onClick={fetchSalesData} style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 700, color: 'inherit', textDecoration: 'underline', cursor: 'pointer' }}>Try again</button>
                </p>
            )}
            <OrderSummaryCards summary={orderSummary} />

            <div className="sales-grid">
                <div className="main-stats">
                    <div className="white-card" style={{ padding: '24px' }}>
                        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
                            <h3 style={{ fontSize: '18px' }}>Product Performance</h3>
                            <div className="filter-wrapper" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                                <div style={{ display: 'flex', gap: '6px' }}>
                                    {SALE_TYPES.map(([value, label]) => (
                                        <button key={value} type="button" className="btn-page" aria-pressed={saleType === value}
                                            style={saleType === value ? { borderColor: 'var(--accent)', color: 'var(--accent)', background: 'var(--accent-light)' } : undefined}
                                            onClick={() => { setSaleType(value); setCurrentPage(1); }}>{label}</button>
                                    ))}
                                </div>
                                <div className="select-box-mini">
                                    <ShoppingBag size={14} />
                                    <select
                                        value={selectedProductId}
                                        onChange={e => { setSelectedProductId(e.target.value); setCurrentPage(1); }}
                                    >
                                        <option value="all">All Products</option>
                                        {products.map(p => (
                                            <option key={p.id} value={p.id}>{p.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </div>
                        {loading ? (
                            <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
                                <div className="spinner"></div>
                                <p style={{ marginTop: '12px' }}>Analyzing sales data...</p>
                            </div>
                        ) : (
                            <div className="table-container">
                                <table className="modern-table">
                                    <thead>
                                        <tr>
                                            <th className="col-name">Product Name</th>
                                            <th className="col-price">Price</th>
                                            {showPacks && <th className="col-qty">Packs Sold</th>}
                                            {showWeight && <th className="col-qty">Weight Sold</th>}
                                            {saleType === 'all' && <th className="col-revenue">Pack Revenue</th>}
                                            {saleType === 'all' && <th className="col-revenue">Weight Revenue</th>}
                                            <th className="col-revenue">{saleType === 'all' ? 'Total' : 'Revenue'}</th>
                                            <th className="col-trend">Share</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {paginatedData.length === 0 ? (
                                            <tr><td colSpan={columnCount} style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>No sales data found for the selected criteria.</td></tr>
                                        ) : (
                                            paginatedData.map((p, i) => (
                                                <tr key={p.id}>
                                                    <td className="col-name">
                                                        <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{p.name}</div>
                                                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>ID: {p.id}</div>
                                                    </td>
                                                    <td className="col-price" style={{ fontWeight: 600 }}>
                                                        {showPacks && <div>₹{p.price}</div>}
                                                        {showWeight && p.pricePerKg != null && <div style={{ fontSize: showPacks ? '12px' : undefined, whiteSpace: 'nowrap' }}>₹{p.pricePerKg}/kg</div>}
                                                    </td>
                                                    {showPacks && <td className="col-qty" style={{ fontWeight: 700, color: 'var(--text-main)' }}>{p.totalQuantity}</td>}
                                                    {showWeight && <td className="col-qty" style={{ fontWeight: 700, color: 'var(--text-main)', whiteSpace: 'nowrap' }}>{p.totalGrams > 0 ? formatGrams(p.totalGrams) : '0'}</td>}
                                                    {saleType === 'all' && <td className="col-revenue">{rupees(p.packRevenue)}</td>}
                                                    {saleType === 'all' && <td className="col-revenue">{rupees(p.weightRevenue)}</td>}
                                                    <td className="col-revenue" style={{ fontWeight: 800, color: 'var(--accent)' }}>{rupees(p.shownRevenue)}</td>
                                                    <td className="col-trend">
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                            <div className="progress-bar-small">
                                                                <div style={{
                                                                    width: `${(p.shownRevenue / (typedData[0]?.shownRevenue || 1)) * 100}%`,
                                                                    background: COLORS[i % COLORS.length]
                                                                }}></div>
                                                            </div>
                                                            <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)' }}>
                                                                {share(p)}%
                                                            </span>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>

                                {/* Pagination */}
                                {totalPages > 1 && (
                                    <div className="pagination-wrapper">
                                        <button
                                            disabled={currentPage === 1}
                                            onClick={() => setCurrentPage(prev => prev - 1)}
                                            className="btn-page"
                                        >
                                            Previous
                                        </button>
                                        <div className="page-info">Page {currentPage} of {totalPages}</div>
                                        <button
                                            disabled={currentPage === totalPages}
                                            onClick={() => setCurrentPage(prev => prev + 1)}
                                            className="btn-page"
                                        >
                                            Next
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                <div className="side-panels">
                    <div className="white-card" style={{ padding: '24px' }}>
                        <h3 style={{ fontSize: '16px', marginBottom: '4px' }}>Top 10 Products</h3>
                        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '24px' }}>By total revenue contribution</p>
                        <div style={{ width: '100%', height: '320px' }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={topProducts} layout="vertical" margin={{ left: -20, right: 20 }}>
                                    <XAxis type="number" hide />
                                    <YAxis dataKey="name" type="category" hide />
                                    <Tooltip
                                        cursor={{ fill: 'rgba(99, 102, 241, 0.05)' }}
                                        contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: 'var(--shadow-lg)', padding: '12px' }}
                                        formatter={(val) => [rupees(val), 'Revenue']}
                                    />
                                    <Bar dataKey="shownRevenue" radius={[0, 6, 6, 0]} barSize={24}>
                                        {topProducts.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    <div className="white-card" style={{ padding: '24px' }}>
                        <h3 style={{ fontSize: '16px', marginBottom: '20px' }}>Revenue Distribution</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                            {topProducts.slice(0, 5).map((p, i) => (
                                <div key={p.id}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '8px' }}>
                                        <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>{p.name}</span>
                                        <span style={{ fontWeight: 800, color: COLORS[i % COLORS.length] }}>{share(p)}%</span>
                                    </div>
                                    <div className="distribution-bar">
                                        <div style={{
                                            width: `${share(p)}%`,
                                            background: COLORS[i % COLORS.length]
                                        }}></div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            <style dangerouslySetInnerHTML={{
                __html: `
                .stat-mini { display: flex; align-items: center; gap: 20px; padding: 24px; border-radius: 20px; transition: transform 0.2s; }
                .stat-mini:hover { transform: translateY(-2px); }
                .stat-icon-box { width: 52px; height: 52px; border-radius: 14px; display: flex; align-items: center; justify-content: center; }
                .stat-mini label { font-size: 11px; color: var(--text-muted); font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; }
                .stat-mini .value { font-size: 22px; font-weight: 800; color: var(--text-main); margin-top: 2px; }
                
                .select-box-mini { 
                    display: flex; align-items: center; gap: 8px; 
                    background: var(--bg-app); border: 1px solid var(--border-color); 
                    padding: 8px 14px; border-radius: 10px; min-width: 200px;
                }
                .select-box-mini select { border: none; background: transparent; outline: none; font-size: 13px; flex: 1; color: var(--text-main); font-weight: 600; cursor: pointer; }
                
                .modern-table { width: 100%; border-collapse: collapse; margin-top: 8px; }
                .modern-table th { 
                    color: var(--text-muted); 
                    font-size: 11px; 
                    font-weight: 700; 
                    text-transform: uppercase; 
                    letter-spacing: 0.5px; 
                    padding: 16px; 
                    text-align: left;
                    border-bottom: 1px solid var(--border-color);
                }
                .modern-table td { 
                    padding: 16px; 
                    text-align: left;
                    border-bottom: 1px solid #f8fafc;
                    transition: background 0.2s;
                }
                .modern-table tr:hover td { background: #f8fafc; }
                
                /* The table needs the full width on laptops and tablets, so the side cards go below it */
                .sales-grid { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 32px; align-items: start; }
                .sales-grid .side-panels { display: grid; gap: 24px; }
                .sales-grid .table-container { overflow-x: auto; }
                @media (max-width: 1500px) {
                    .sales-grid { grid-template-columns: minmax(0, 1fr); }
                    .sales-grid .side-panels { grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); align-items: start; }
                }

                .col-name { width: 30%; }
                .col-price { width: 15%; text-align: right !important; }
                .col-qty { width: 15%; text-align: right !important; }
                .col-revenue { width: 15%; text-align: right !important; }
                .col-trend { width: 15%; text-align: right !important; }

                .progress-bar-small { width: 60px; height: 6px; background: #f1f5f9; border-radius: 3px; overflow: hidden; display: inline-block; }
                .progress-bar-small div { height: 100%; border-radius: 3px; }
                
                .distribution-bar { height: 8px; background: #f1f5f9; border-radius: 4px; overflow: hidden; }
                .distribution-bar div { height: 100%; border-radius: 4px; }

                .pagination-wrapper { display: flex; align-items: center; justify-content: flex-end; gap: 16px; margin-top: 32px; padding-top: 24px; }
                .btn-page { padding: 8px 16px; border-radius: 8px; border: 1px solid var(--border-color); background: white; font-size: 13px; font-weight: 600; cursor: pointer; transition: all 0.2s; }
                .btn-page:hover:not(:disabled) { background: var(--bg-app); border-color: var(--accent); color: var(--accent); }
                .btn-page:disabled { opacity: 0.5; cursor: not-allowed; }
                .page-info { font-size: 13px; color: var(--text-muted); font-weight: 500; }

                .spinner { width: 24px; height: 24px; border: 3px solid var(--border-color); border-top-color: var(--accent); border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto; }
                @keyframes spin { to { transform: rotate(360deg); } }
            `}} />
        </div>
    );
}
