import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw, MapPin, AlertCircle, Activity } from 'lucide-react';
import { API_ENDPOINTS, getHeaders } from '../apiConfig';
import Pagination from '../components/Pagination';
import { formatActivity, formatActivityTime, formatActivityDay } from '../activityFormat';

const PAGE_SIZE = 20;

const branchLabel = (branch, role) =>
    role === 'superadmin' && branch.Tenant?.name ? `${branch.Tenant.name} · ${branch.name}` : branch.name;

export default function LiveActivity() {
    const navigate = useNavigate();
    const role = localStorage.getItem('adminRole');
    const canPickBranch = role === 'superadmin' || role === 'tenant';
    const [searchParams, setSearchParams] = useSearchParams();

    // Filter + page live in the URL so refresh / back keep the view.
    // First visit falls back to the branch picked in the top bar (tenant), like the dashboard.
    const branchId = searchParams.has('branch')
        ? searchParams.get('branch')
        : (role === 'tenant' ? localStorage.getItem('selectedBranchId') || '' : '');
    const page = Math.max(1, parseInt(searchParams.get('page'), 10) || 1);

    const [branches, setBranches] = useState([]);
    const [feed, setFeed] = useState({ data: [], total: 0, totalPages: 0 });
    const [status, setStatus] = useState('loading'); // loading | refreshing | ready | error
    const [error, setError] = useState('');
    const abortRef = useRef(null);

    const updateParams = (next) => {
        const params = new URLSearchParams(searchParams);
        Object.entries(next).forEach(([k, v]) => params.set(k, v));
        setSearchParams(params);
    };

    useEffect(() => {
        if (!canPickBranch) return;
        fetch(API_ENDPOINTS.BRANCHES, { headers: getHeaders() })
            .then(res => (res.ok ? res.json() : []))
            .then(data => setBranches(Array.isArray(data) ? data : []))
            .catch(() => setBranches([]));
    }, [canPickBranch]);

    const loadFeed = useCallback(async ({ silent = false } = {}) => {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        setStatus(silent ? 'refreshing' : 'loading');
        setError('');

        const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
        if (branchId) params.set('branchId', branchId);

        try {
            const res = await fetch(`${API_ENDPOINTS.ANALYTICS_ACTIVITY}?${params}`, {
                headers: getHeaders(),
                signal: controller.signal
            });
            if (res.status === 401) return navigate('/login');
            const body = await res.json().catch(() => ({}));
            if (!res.ok) {
                setError(res.status === 403
                    ? 'You do not have access to this branch.'
                    : body.error || 'Could not load activity. Please try again.');
                setStatus('error');
                return;
            }
            setFeed({ data: body.data || [], total: body.total || 0, totalPages: body.totalPages || 0 });
            setStatus('ready');
            // A page past the end (e.g. old link) jumps back to the last real page.
            if (body.totalPages > 0 && page > body.totalPages) updateParams({ page: String(body.totalPages) });
        } catch (e) {
            if (e.name === 'AbortError') return;
            setError('Network problem. Check your connection and try again.');
            setStatus('error');
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [branchId, page]);

    useEffect(() => {
        loadFeed();
        return () => abortRef.current?.abort();
    }, [loadFeed]);

    const branchNames = useMemo(() => new Map(branches.map(b => [String(b.id), b.name])), [branches]);
    const showBranchOnRows = canPickBranch && !branchId;

    // Group rows under day headings, newest first (rows already arrive sorted).
    const groups = useMemo(() => {
        const out = [];
        feed.data.forEach(log => {
            const day = formatActivityDay(log.createdAt);
            if (!out.length || out[out.length - 1].day !== day) out.push({ day, items: [] });
            out[out.length - 1].items.push(log);
        });
        return out;
    }, [feed.data]);

    const selectedBranchName = branchId ? (branchNames.get(String(branchId)) || 'Selected branch') : 'All branches';

    return (
        <div className="dashboard-content">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap', marginBottom: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    <button className="btn-outline" style={{ padding: '8px 10px' }} onClick={() => navigate('/admin')} aria-label="Back to dashboard">
                        <ArrowLeft size={16} />
                    </button>
                    <div>
                        <h1 style={{ fontSize: '24px', fontWeight: 800 }}>Live Activity</h1>
                        <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginTop: '4px' }}>
                            What customers are doing on WhatsApp{status === 'ready' ? ` · ${feed.total.toLocaleString()} events` : ''}
                        </p>
                    </div>
                </div>

                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    {canPickBranch && (
                        <div className="mini-filter-dropdown" style={{ background: 'white', border: '1px solid var(--border-color)', padding: '8px 12px', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <MapPin size={14} color="var(--text-muted)" />
                            <select
                                value={branchId}
                                onChange={e => updateParams({ branch: e.target.value, page: '1' })}
                                style={{ fontSize: '13px', fontWeight: 600, minWidth: '160px' }}
                                aria-label="Filter by branch"
                            >
                                <option value="">All branches</option>
                                {branches.map(b => <option key={b.id} value={String(b.id)}>{branchLabel(b, role)}</option>)}
                            </select>
                        </div>
                    )}
                    <button
                        className="btn-outline"
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}
                        onClick={() => loadFeed({ silent: true })}
                        disabled={status === 'loading' || status === 'refreshing'}
                    >
                        <RefreshCw size={14} className={status === 'refreshing' ? 'spin' : ''} />
                        {status === 'refreshing' ? 'Refreshing…' : 'Refresh'}
                    </button>
                </div>
            </div>

            <div className="white-card">
                {status === 'loading' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }} aria-busy="true">
                        {Array.from({ length: 6 }).map((_, i) => (
                            <div key={i} style={{ display: 'flex', gap: '14px', opacity: 0.6 }}>
                                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'var(--bg-app)' }} />
                                <div style={{ flex: 1 }}>
                                    <div style={{ height: '12px', width: '55%', background: 'var(--bg-app)', borderRadius: '6px' }} />
                                    <div style={{ height: '10px', width: '30%', background: 'var(--bg-app)', borderRadius: '6px', marginTop: '8px' }} />
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {status === 'error' && (
                    <div style={{ textAlign: 'center', padding: '40px 20px' }}>
                        <AlertCircle size={28} color="#ef4444" />
                        <p style={{ fontWeight: 600, marginTop: '12px' }}>{error}</p>
                        <button className="btn-primary" style={{ margin: '16px auto 0' }} onClick={() => loadFeed()}>Try again</button>
                    </div>
                )}

                {(status === 'ready' || status === 'refreshing') && feed.data.length === 0 && (
                    <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
                        <Activity size={28} />
                        <p style={{ fontWeight: 600, marginTop: '12px', color: 'var(--text-main)' }}>No activity yet</p>
                        <p style={{ fontSize: '13px', marginTop: '4px' }}>
                            {branchId ? `Nothing recorded for ${selectedBranchName}.` : 'Customer actions will show up here as they happen.'}
                        </p>
                    </div>
                )}

                {(status === 'ready' || status === 'refreshing') && feed.data.length > 0 && (
                    <div style={{ opacity: status === 'refreshing' ? 0.6 : 1, transition: 'opacity 0.2s' }}>
                        {groups.map(group => (
                            <div key={group.day} style={{ marginBottom: '24px' }}>
                                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '12px' }}>
                                    {group.day}
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                    {group.items.map(log => {
                                        const act = formatActivity(log);
                                        const Icon = act.icon;
                                        const branchName = showBranchOnRows && log.branchId ? branchNames.get(String(log.branchId)) : null;
                                        return (
                                            <div key={log.id} style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
                                                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: `${act.color}15`, color: act.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                    <Icon size={16} />
                                                </div>
                                                <div style={{ flex: 1, minWidth: 0 }}>
                                                    <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)', lineHeight: 1.4, overflowWrap: 'anywhere' }}>{act.text}</div>
                                                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                                                        <span>{log.customerPhone || 'Unknown customer'}</span>
                                                        {branchName && <span>· {branchName}</span>}
                                                    </div>
                                                </div>
                                                <div style={{ fontSize: '12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{formatActivityTime(log.createdAt)}</div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                        <Pagination
                            currentPage={page}
                            totalPages={feed.totalPages}
                            onPageChange={(p) => { updateParams({ page: String(p) }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                        />
                    </div>
                )}
            </div>
        </div>
    );
}
