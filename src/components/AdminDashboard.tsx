import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bot,
  CheckCircle2,
  Crown,
  Lock,
  Megaphone,
  Package,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  ShoppingCart,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { SafeImage } from './SafeImage.tsx';

type AdminSection =
  | 'overview'
  | 'orders'
  | 'products'
  | 'subscriptions'
  | 'clones'
  | 'broadcast'
  | 'groups'
  | 'customers'
  | 'settings';

interface AdminDashboardProps {
  adminToken: string | null;
  onSetAdminToken: (token: string | null) => void;
  onOverviewChanged: () => void;
}

interface DashboardPayload {
  settings: Record<string, string>;
  report: {
    totalRevenue: number;
    productRevenue: number;
    subRevenue: number;
    cloneRevenue: number;
    totalOrders: number;
    completedOrders: number;
    pendingVerification: number;
    activeSubscriptions: number;
    pendingSubscriptions: number;
    activeClones: number;
    pendingClones: number;
    totalCustomers: number;
  };
  categories: Array<{
    id: number;
    name_id: string;
    name_en: string;
    description_id: string;
    description_en: string;
    image_url: string;
  }>;
  products: Array<{
    id: number;
    category_id: number;
    name_id: string;
    name_en: string;
    description_id: string;
    description_en: string;
    price: number;
    stock: number;
    image_url: string;
    delivery_items: string;
    is_active: number;
  }>;
  orders: Array<{
    id: number;
    order_code: string;
    user_telegram_id: string;
    user_username: string;
    product_id: number;
    product_name: string;
    quantity: number;
    total_amount: number;
    status: string;
    delivered_payload: string;
    created_at: string;
  }>;
  plans: Array<{
    id: number;
    name_id: string;
    name_en: string;
    price: number;
    duration_days: number;
    is_active: number;
  }>;
  subscriptions: Array<{
    id: number;
    sub_code: string;
    user_telegram_id: string;
    user_username: string;
    plan_name: string;
    amount: number;
    status: string;
    starts_at: string | null;
    expires_at: string | null;
    created_at: string;
  }>;
  clones: Array<{
    id: number;
    clone_code: string;
    owner_telegram_id: string;
    owner_username: string;
    bot_username: string;
    token_masked: string;
    price: number;
    status: string;
    created_at: string;
  }>;
  customers: Array<{
    telegram_id: string;
    username: string;
    full_name: string;
    language: string;
    total_spent: number;
    order_count: number;
    is_banned: number;
  }>;
  groups: Array<{
    chat_id: string;
    title: string;
    type?: string;
    welcome_enabled: number;
    goodbye_enabled: number;
    max_warns: number;
  }>;
  groupWarns: Array<{
    id: number;
    chat_id: string;
    chat_title: string;
    user_telegram_id: string;
    user_username: string;
    warn_count: number;
    last_reason: string;
  }>;
  broadcastLogs: Array<{
    id: number;
    product_name: string;
    target_chat_id: string;
    status: string;
    sent_at: string;
  }>;
  runtime?: {
    mainRunning: boolean;
    mainUsername: string;
    mainError: string;
    activeCloneCount: number;
  };
  envBotTokenConfigured?: boolean;
}

const IMAGE_PRESETS = [
  { label: 'Welcome Showcase', url: '/src/assets/images/yuest_welcome_banner_1796495374158.jpg' },
  { label: 'Catalog Cards', url: '/src/assets/images/yuest_shop_catalog_1796495373861.jpg' },
  { label: 'Boutique Gift Box', url: '/src/assets/images/yuest_orders_bag_1796495373601.jpg' },
  { label: 'VIP Clone Figurine', url: '/src/assets/images/yuest_vip_clone_1796495375148.jpg' },
  { label: 'QRIS Stand', url: '/src/assets/images/yuest_payment_qris_1796495374864.jpg' },
  { label: 'Pastel Archway', url: '/src/assets/images/yuest_group_welcome_1796495375174.jpg' },
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  adminToken,
  onSetAdminToken,
  onOverviewChanged,
}) => {
  const [authStatus, setAuthStatus] = useState<{
    claimed: boolean;
    envConfigured: boolean;
    adminUsername: string;
  } | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [section, setSection] = useState<AdminSection>('overview');
  const [selectedCloneId, setSelectedCloneId] = useState<string>('');
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');

  // Product Form State
  const [editingProdId, setEditingProdId] = useState<number | null>(null);
  const [prodForm, setProdForm] = useState({
    category_id: 1,
    name_id: '',
    name_en: '',
    description_id: '',
    description_en: '',
    price: 25000,
    stock: 10,
    image_url: IMAGE_PRESETS[1].url,
    delivery_items: '',
  });

  // Category Form State
  const [catForm, setCatForm] = useState({
    name_id: '',
    name_en: '',
    image_url: IMAGE_PRESETS[1].url,
  });

  // Plan Form State
  const [planForm, setPlanForm] = useState({
    name_id: '',
    name_en: '',
    price: 50000,
    duration_days: 30,
  });

  // Settings Draft
  const [settingsDraft, setSettingsDraft] = useState<Record<string, string>>({});
  const [applyLangToAll, setApplyLangToAll] = useState(true);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });

  // Custom Order Delivery Override
  const [deliveryOverride, setDeliveryOverride] = useState<Record<number, string>>({});

  // Warn Form
  const [warnForm, setWarnForm] = useState({
    chatId: '-1002026001',
    userTelegramId: '77001122',
    userUsername: 'pastel_guest',
    reason: 'Manual moderator warn',
  });

  // Broadcast Target Group / Channel Form
  const [targetForm, setTargetForm] = useState({
    chatId: '',
    title: '',
    type: 'channel' as 'channel' | 'supergroup',
  });

  // Permanent Main Bot Token Form
  const [botTokenInput, setBotTokenInput] = useState('');
  const [botTokenBusy, setBotTokenBusy] = useState(false);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3500);
  };

  useEffect(() => {
    fetch('/api/admin/auth/status')
      .then((r) => r.json())
      .then((s) => setAuthStatus(s))
      .catch(() => {});
  }, []);

  const fetchDashboard = async (tokenOverride?: string, cloneOverride?: string) => {
    const tok = tokenOverride ?? adminToken;
    if (!tok) return;
    setLoading(true);
    try {
      const cid = cloneOverride !== undefined ? cloneOverride : selectedCloneId;
      const query = cid ? `?cloneId=${encodeURIComponent(cid)}` : '';
      const res = await fetch(`/api/admin/dashboard${query}`, {
        headers: { Authorization: `Bearer ${tok}` },
      });
      if (res.status === 401) {
        onSetAdminToken(null);
        return;
      }
      const payload: DashboardPayload = await res.json();
      setData(payload);
      setSettingsDraft(payload.settings || {});
      if (payload.categories.length > 0 && !editingProdId) {
        setProdForm((f) => ({ ...f, category_id: payload.categories[0].id }));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (adminToken) {
      fetchDashboard();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminToken, selectedCloneId]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const endpoint = authStatus?.claimed ? '/api/admin/auth/login' : '/api/admin/auth/claim';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAuthError(json.error || 'Authentication failed');
        return;
      }
      setPasswordInput('');
      onSetAdminToken(json.token);
      setAuthStatus((prev) => (prev ? { ...prev, claimed: true } : prev));
    } finally {
      setAuthBusy(false);
    }
  };

  const apiCall = async (url: string, method: string, body?: any) => {
    const cid = selectedCloneId ? `?cloneId=${encodeURIComponent(selectedCloneId)}` : '';
    const res = await fetch(`${url}${cid}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Action failed');
    }
    const json = await res.json();
    await fetchDashboard();
    onOverviewChanged();
    return json;
  };

  const handleFileUpload = (file: File | undefined, onLoaded: (url: string) => void) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      const dataUrl = reader.result;
      try {
        const res = await fetch('/api/admin/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ dataUrl }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json.url) {
            onLoaded(json.url);
            showNotice(`Media ${file.name} berhasil diunggah.`);
            return;
          }
        }
        const err = await res.json().catch(() => ({}));
        showNotice(err.error || 'Gagal mengunggah media.');
      } catch {
        onLoaded(dataUrl);
      }
    };
    reader.readAsDataURL(file);
  };

  if (!adminToken) {
    return (
      <div className="max-w-md mx-auto px-6 py-16">
        <div className="bg-white border border-[#EDE0E7] rounded-2xl p-8 space-y-6">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-[#FDF1F6] border border-[#F3D5E1] flex items-center justify-center text-[#B84D74]">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">
              {authStatus && !authStatus.claimed
                ? 'Claim Admin Console (@yumee_yue)'
                : 'Admin Sign In (@yumee_yue)'}
            </h1>
            <p className="text-sm text-slate-600">
              {authStatus && !authStatus.claimed
                ? 'Set your primary admin password to secure product management, QRIS verification, and Clone Bot controls.'
                : 'Enter your admin password to manage products, verify QRIS payments, and control bot instances.'}
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                {authStatus && !authStatus.claimed ? 'New Admin Password (min. 6 chars)' : 'Admin Password'}
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter password..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E5D5DF] bg-[#FDF9FB] focus:outline-none focus:ring-2 focus:ring-[#E485A7]"
              />
            </div>

            {authError && (
              <p className="text-xs font-medium text-rose-600">{authError}</p>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-2.5 px-4 text-sm font-semibold rounded-xl bg-[#C95D84] hover:bg-[#B84D74] text-white transition-colors"
            >
              {authBusy
                ? 'Verifying...'
                : authStatus && !authStatus.claimed
                  ? 'Set Admin Password & Open Dashboard'
                  : 'Sign In to Dashboard'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: 'Overview & Reports', icon: <BarChart3 className="w-4 h-4" /> },
    {
      id: 'orders',
      label: 'Orders & QRIS',
      icon: <ShoppingCart className="w-4 h-4" />,
      badge: data?.report.pendingVerification || 0,
    },
    { id: 'products', label: 'Products & Categories', icon: <Package className="w-4 h-4" /> },
    {
      id: 'subscriptions',
      label: 'VIP Subscriptions',
      icon: <Crown className="w-4 h-4" />,
      badge: data?.report.pendingSubscriptions || 0,
    },
    {
      id: 'clones',
      label: 'Clone Bot VIP',
      icon: <Bot className="w-4 h-4" />,
      badge: data?.report.pendingClones || 0,
    },
    { id: 'broadcast', label: 'Auto Broadcast', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'groups', label: 'Group Moderation', icon: <Shield className="w-4 h-4" /> },
    { id: 'customers', label: 'Customers', icon: <Users className="w-4 h-4" /> },
    { id: 'settings', label: 'Bahasa, QRIS & Gambar', icon: <Settings className="w-4 h-4" /> },
  ];

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingProdId) {
        await apiCall(`/api/admin/products/${editingProdId}`, 'PUT', prodForm);
        showNotice('Product updated successfully.');
      } else {
        await apiCall('/api/admin/products', 'POST', prodForm);
        showNotice('New product added.');
      }
      setEditingProdId(null);
      setProdForm({
        category_id: data?.categories[0]?.id || 1,
        name_id: '',
        name_en: '',
        description_id: '',
        description_en: '',
        price: 25000,
        stock: 10,
        image_url: IMAGE_PRESETS[1].url,
        delivery_items: '',
      });
    } catch (err: any) {
      showNotice(err.message);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Sidebar (240px) */}
        <aside className="w-full lg:w-[240px] shrink-0 bg-white border border-[#EDE0E7] rounded-2xl p-3 space-y-1">
          <div className="px-3 py-2.5 border-b border-[#F2E6EC] mb-2">
            <p className="text-xs font-medium text-[#B84D74]">Primary Admin</p>
            <p className="text-sm font-bold text-slate-900">@{authStatus?.adminUsername || 'yumee_yue'}</p>
          </div>

          {data && data.clones.filter((c) => c.status === 'Active').length > 0 && (
            <div className="px-2 pb-2">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Target Database
              </label>
              <select
                value={selectedCloneId}
                onChange={(e) => setSelectedCloneId(e.target.value)}
                className="w-full text-xs border border-[#E5D5DF] rounded-lg px-2 py-1.5 bg-[#FDF9FB] text-slate-800"
              >
                <option value="">Main: YueStBot</option>
                {data.clones
                  .filter((c) => c.status === 'Active')
                  .map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      Clone: @{c.bot_username}
                    </option>
                  ))}
              </select>
            </div>
          )}

          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                section === item.id
                  ? 'bg-[#FDF1F6] text-[#B84D74] font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="font-mono text-[11px] font-semibold text-[#B84D74] tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 w-full space-y-6">
          {/* Top workspace bar */}
          <div className="flex items-center justify-between gap-4 bg-white border border-[#EDE0E7] rounded-2xl px-6 py-4">
            <div>
              <p className="text-xs text-slate-500">
                {selectedCloneId ? `Managing Isolated Clone #${selectedCloneId}` : 'Main Store Database'}
              </p>
              <h2 className="text-lg font-bold text-slate-900">
                {navItems.find((n) => n.id === section)?.label}
              </h2>
            </div>
            <div className="flex items-center gap-3">
              {notice && <span className="text-xs font-medium text-[#376391]">{notice}</span>}
              <button
                type="button"
                onClick={() => fetchDashboard()}
                disabled={loading}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E5D5DF] bg-white hover:bg-[#FDF9FB] text-slate-700 inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {!data ? (
            <div className="bg-white border border-[#EDE0E7] rounded-2xl p-10 text-center text-sm text-slate-500">
              Loading SQLite store data...
            </div>
          ) : (
            <>
              {/* 1. OVERVIEW & TRANSACTION REPORTS */}
              {section === 'overview' && (
                <div className="space-y-6">
                  {data.runtime && !data.runtime.mainRunning && (
                    <div className="bg-[#FDF1F6] border border-[#F3D5E1] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-[#9E395E]">
                          Token Bot Telegram Belum Terpasang Permanen
                        </p>
                        <p className="text-xs text-slate-600">
                          Pasang token dari @BotFather satu kali agar bot langsung online dan tersimpan permanen di database SQLite.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSection('settings')}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#C95D84] hover:bg-[#B84D74] text-white whitespace-nowrap"
                      >
                        Pasang Token Bot
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-[#EDE0E7] rounded-xl p-5 space-y-1">
                      <p className="text-xs text-slate-500">Total Verified Revenue</p>
                      <p className="text-xl font-bold font-mono text-slate-900 tabular-nums">
                        Rp {Math.round(data.report.totalRevenue).toLocaleString('id-ID')}
                      </p>
                      <p className="text-xs text-[#B84D74] tabular-nums">
                        Products: Rp {Math.round(data.report.productRevenue).toLocaleString('id-ID')}
                      </p>
                    </div>
                    <div className="bg-white border border-[#EDE0E7] rounded-xl p-5 space-y-1">
                      <p className="text-xs text-slate-500">Orders &amp; Verification</p>
                      <p className="text-xl font-bold font-mono text-slate-900 tabular-nums">
                        {data.report.completedOrders} / {data.report.totalOrders}
                      </p>
                      <p className="text-xs text-amber-700 tabular-nums">
                        {data.report.pendingVerification} awaiting QRIS check
                      </p>
                    </div>
                    <div className="bg-white border border-[#EDE0E7] rounded-xl p-5 space-y-1">
                      <p className="text-xs text-slate-500">VIP Subscriptions</p>
                      <p className="text-xl font-bold font-mono text-slate-900 tabular-nums">
                        {data.report.activeSubscriptions} Active
                      </p>
                      <p className="text-xs text-[#376391] tabular-nums">
                        Sub Revenue: Rp {Math.round(data.report.subRevenue).toLocaleString('id-ID')}
                      </p>
                    </div>
                    <div className="bg-white border border-[#EDE0E7] rounded-xl p-5 space-y-1">
                      <p className="text-xs text-slate-500">Clone Bots &amp; Users</p>
                      <p className="text-xl font-bold font-mono text-slate-900 tabular-nums">
                        {data.report.activeClones} Clones · {data.report.totalCustomers} Users
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        Clone Revenue: Rp {Math.round(data.report.cloneRevenue).toLocaleString('id-ID')}
                      </p>
                    </div>
                  </div>

                  {/* Recent Orders Quick Table */}
                  <div className="bg-white border border-[#EDE0E7] rounded-2xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-[#F2E6EC] flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900">Recent Transactions</h3>
                      <button
                        type="button"
                        onClick={() => setSection('orders')}
                        className="text-xs font-medium text-[#B84D74] hover:underline"
                      >
                        Manage All Orders
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#FBF6F8] text-slate-500 border-b border-[#F2E6EC]">
                          <tr>
                            <th className="py-3 px-4 font-medium">Order Code</th>
                            <th className="py-3 px-4 font-medium">Buyer</th>
                            <th className="py-3 px-4 font-medium">Product</th>
                            <th className="py-3 px-4 font-medium text-right">Amount</th>
                            <th className="py-3 px-4 font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F2E6EC]">
                          {data.orders.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-8 text-center text-slate-500">
                                No transactions recorded yet. Place a test QRIS order in Bot Preview.
                              </td>
                            </tr>
                          ) : (
                            data.orders.slice(0, 8).map((o) => (
                              <tr key={o.id} className="hover:bg-[#FDF9FB]">
                                <td className="py-3 px-4 font-mono font-medium text-slate-900">
                                  {o.order_code}
                                </td>
                                <td className="py-3 px-4 text-slate-600">
                                  @{o.user_username || o.user_telegram_id}
                                </td>
                                <td className="py-3 px-4 text-slate-900">{o.product_name}</td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums">
                                  Rp {Math.round(o.total_amount).toLocaleString('id-ID')}
                                </td>
                                <td className="py-3 px-4 font-medium text-slate-700">{o.status}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. ORDERS & QRIS PAYMENT VERIFICATION */}
              {section === 'orders' && (
                <div className="bg-white border border-[#EDE0E7] rounded-2xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#F2E6EC]">
                    <h3 className="text-sm font-bold text-slate-900">
                      QRIS Payment Verification &amp; Automatic Delivery
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Payments must be verified before digital products are delivered to the buyer.
                    </p>
                  </div>
                  <div className="divide-y divide-[#F2E6EC]">
                    {data.orders.length === 0 ? (
                      <div className="p-10 text-center text-sm text-slate-500">
                        No orders yet. Try buying a product in the Bot Preview tab.
                      </div>
                    ) : (
                      data.orders.map((o) => (
                        <div
                          key={o.id}
                          className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                              <span className="font-mono font-semibold text-slate-900">
                                {o.order_code}
                              </span>
                              <span>·</span>
                              <span>@{o.user_username || o.user_telegram_id}</span>
                              <span>·</span>
                              <span>{o.created_at.slice(0, 16).replace('T', ' ')}</span>
                            </div>
                            <p className="text-sm font-semibold text-slate-900">{o.product_name}</p>
                            <p className="text-xs font-mono text-[#B84D74] tabular-nums">
                              QRIS Rp {Math.round(o.total_amount).toLocaleString('id-ID')} · Status:{' '}
                              <span className="font-semibold">{o.status}</span>
                            </p>
                            {o.delivered_payload && (
                              <p className="text-xs font-mono bg-[#F4F8FC] text-slate-700 px-3 py-1.5 rounded-lg mt-1">
                                Delivered: {o.delivered_payload}
                              </p>
                            )}
                          </div>

                          {o.status !== 'completed' && o.status !== 'rejected' && (
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                              <input
                                type="text"
                                placeholder="Optional custom delivery key..."
                                value={deliveryOverride[o.id] || ''}
                                onChange={(e) =>
                                  setDeliveryOverride((prev) => ({
                                    ...prev,
                                    [o.id]: e.target.value,
                                  }))
                                }
                                className="text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB] w-52"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  apiCall(`/api/admin/orders/${o.id}/verify`, 'POST', {
                                    deliveryPayload: deliveryOverride[o.id] || undefined,
                                  }).then(() => showNotice(`Verified & delivered ${o.order_code}`))
                                }
                                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white inline-flex items-center gap-1.5 whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Verify &amp; Deliver</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  apiCall(`/api/admin/orders/${o.id}/reject`, 'POST', {
                                    reason: 'QRIS transfer not received',
                                  }).then(() => showNotice(`Rejected ${o.order_code}`))
                                }
                                className="px-3 py-2 text-xs font-semibold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* 3. PRODUCTS & CATEGORIES */}
              {section === 'products' && (
                <div className="space-y-6">
                  {/* Add / Edit Product Form */}
                  <form
                    onSubmit={handleSaveProduct}
                    className="bg-white border border-[#EDE0E7] rounded-2xl p-6 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900">
                        {editingProdId ? 'Edit Product' : 'Add New Digital Product'}
                      </h3>
                      {editingProdId && (
                        <button
                          type="button"
                          onClick={() => setEditingProdId(null)}
                          className="text-xs text-slate-500 hover:text-slate-900"
                        >
                          Cancel Edit
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Category
                        </label>
                        <select
                          value={prodForm.category_id}
                          onChange={(e) =>
                            setProdForm({ ...prodForm, category_id: Number(e.target.value) })
                          }
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                        >
                          {data.categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name_id} / {c.name_en}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Name (ID)
                        </label>
                        <input
                          required
                          type="text"
                          value={prodForm.name_id}
                          onChange={(e) => setProdForm({ ...prodForm, name_id: e.target.value })}
                          placeholder="e.g. Canva Pro 1 Tahun"
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Name (EN)
                        </label>
                        <input
                          type="text"
                          value={prodForm.name_en}
                          onChange={(e) => setProdForm({ ...prodForm, name_en: e.target.value })}
                          placeholder="e.g. Canva Pro 1 Year"
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Description (ID)
                        </label>
                        <textarea
                          rows={2}
                          value={prodForm.description_id}
                          onChange={(e) =>
                            setProdForm({ ...prodForm, description_id: e.target.value })
                          }
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Description (EN)
                        </label>
                        <textarea
                          rows={2}
                          value={prodForm.description_en}
                          onChange={(e) =>
                            setProdForm({ ...prodForm, description_en: e.target.value })
                          }
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Price (IDR)
                        </label>
                        <input
                          required
                          type="number"
                          min={0}
                          value={prodForm.price}
                          onChange={(e) =>
                            setProdForm({ ...prodForm, price: Number(e.target.value) })
                          }
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB] font-mono tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Stock
                        </label>
                        <input
                          required
                          type="number"
                          min={0}
                          value={prodForm.stock}
                          onChange={(e) =>
                            setProdForm({ ...prodForm, stock: Number(e.target.value) })
                          }
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB] font-mono tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Foto / GIF Produk (Preset, Upload GIF, atau URL)
                        </label>
                        <div className="space-y-1.5">
                          <div className="flex gap-2">
                            <select
                              value={
                                IMAGE_PRESETS.some((p) => p.url === prodForm.image_url)
                                  ? prodForm.image_url
                                  : ''
                              }
                              onChange={(e) => {
                                if (e.target.value) {
                                  setProdForm({ ...prodForm, image_url: e.target.value });
                                }
                              }}
                              className="flex-1 text-xs px-2 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                            >
                              <option value="">Custom / Upload / GIF</option>
                              {IMAGE_PRESETS.map((p) => (
                                <option key={p.url} value={p.url}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                            <label className="px-2.5 py-2 text-xs font-medium rounded-lg bg-[#EEF6FD] text-[#376391] cursor-pointer whitespace-nowrap">
                              Upload Foto/GIF
                              <input
                                type="file"
                                accept="image/*,image/gif,.gif,video/mp4"
                                className="hidden"
                                onChange={(e) =>
                                  handleFileUpload(e.target.files?.[0], (url) =>
                                    setProdForm({ ...prodForm, image_url: url })
                                  )
                                }
                              />
                            </label>
                          </div>
                          <input
                            type="text"
                            value={prodForm.image_url}
                            onChange={(e) =>
                              setProdForm({ ...prodForm, image_url: e.target.value })
                            }
                            placeholder="https://...gif atau path /uploads/..."
                            className="w-full text-[11px] font-mono px-2.5 py-1.5 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Auto-Delivery Digital Items (1 account/key per line, sent automatically after QRIS verified)
                      </label>
                      <textarea
                        rows={2}
                        value={prodForm.delivery_items}
                        onChange={(e) =>
                          setProdForm({ ...prodForm, delivery_items: e.target.value })
                        }
                        placeholder="EMAIL: user1@domain.com | PASS: secret&#10;LICENSE-KEY-002"
                        className="w-full text-xs font-mono px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                      />
                    </div>

                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#C95D84] hover:bg-[#B84D74] text-white inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{editingProdId ? 'Update Product' : 'Save Product'}</span>
                    </button>
                  </form>

                  {/* Product List */}
                  <div className="bg-white border border-[#EDE0E7] rounded-2xl divide-y divide-[#F2E6EC]">
                    {data.products.map((p) => (
                      <div
                        key={p.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-4">
                          <SafeImage
                            src={p.image_url}
                            alt={p.name_id}
                            className="w-16 h-12 rounded-lg object-cover border border-[#EDE0E7] shrink-0"
                          />
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {p.name_id} / {p.name_en}
                            </p>
                            <p className="text-xs text-slate-500 font-mono tabular-nums">
                              Rp {Math.round(p.price).toLocaleString('id-ID')} · Stock: {p.stock}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProdId(p.id);
                              setProdForm({
                                category_id: p.category_id,
                                name_id: p.name_id,
                                name_en: p.name_en,
                                description_id: p.description_id,
                                description_en: p.description_en,
                                price: p.price,
                                stock: p.stock,
                                image_url: p.image_url,
                                delivery_items: p.delivery_items,
                              });
                            }}
                            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#EEF6FD] text-[#376391] hover:bg-[#DCEBFA]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              apiCall(`/api/admin/products/${p.id}`, 'DELETE').then(() =>
                                showNotice('Product deleted.')
                              )
                            }
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                            aria-label="Delete product"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Categories */}
                  <div className="bg-white border border-[#EDE0E7] rounded-2xl p-6 space-y-4">
                    <h3 className="text-sm font-bold text-slate-900">Categories</h3>
                    <div className="flex flex-wrap gap-2">
                      {data.categories.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#EDE0E7] bg-[#FDFBFC] text-xs"
                        >
                          <span className="font-medium text-slate-800">
                            {c.name_id} · {c.name_en}
                          </span>
                          <button
                            type="button"
                            onClick={() => apiCall(`/api/admin/categories/${c.id}`, 'DELETE')}
                            className="text-rose-500 hover:text-rose-700"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2 pt-2">
                      <input
                        type="text"
                        placeholder="Category Name (ID)"
                        value={catForm.name_id}
                        onChange={(e) => setCatForm({ ...catForm, name_id: e.target.value })}
                        className="text-xs px-3 py-2 rounded-lg border border-[#E5D5DF]"
                      />
                      <input
                        type="text"
                        placeholder="Category Name (EN)"
                        value={catForm.name_en}
                        onChange={(e) => setCatForm({ ...catForm, name_en: e.target.value })}
                        className="text-xs px-3 py-2 rounded-lg border border-[#E5D5DF]"
                      />
                      <input
                        type="text"
                        placeholder="URL Foto / GIF (opsional)"
                        value={catForm.image_url}
                        onChange={(e) => setCatForm({ ...catForm, image_url: e.target.value })}
                        className="text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] font-mono"
                      />
                      <label className="px-3 py-2 text-xs font-medium rounded-lg bg-[#EEF6FD] text-[#376391] cursor-pointer whitespace-nowrap">
                        Upload Foto/GIF
                        <input
                          type="file"
                          accept="image/*,image/gif,.gif,video/mp4"
                          className="hidden"
                          onChange={(e) =>
                            handleFileUpload(e.target.files?.[0], (url) =>
                              setCatForm({ ...catForm, image_url: url })
                            )
                          }
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          apiCall('/api/admin/categories', 'POST', catForm).then(() => {
                            setCatForm({ name_id: '', name_en: '', image_url: IMAGE_PRESETS[1].url });
                            showNotice('Category added.');
                          })
                        }
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#5A8DC2] text-white"
                      >
                        Add Category
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* 4. VIP SUBSCRIPTIONS */}
              {section === 'subscriptions' && (
                <div className="space-y-6">
                  <div className="bg-white border border-[#EDE0E7] rounded-2xl p-6 space-y-4">
                    <h3 className="text-sm font-bold text-slate-900">Subscription Plans</h3>
                    <div className="divide-y divide-[#F2E6EC]">
                      {data.plans.map((plan) => (
                        <div
                          key={plan.id}
                          className="py-3 flex flex-wrap items-center justify-between gap-4 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-900">
                              {plan.name_id} ({plan.duration_days} days)
                            </p>
                            <p className="font-mono text-[#B84D74] tabular-nums">
                              Rp {Math.round(plan.price).toLocaleString('id-ID')}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                apiCall(`/api/admin/plans/${plan.id}`, 'PUT', {
                                  price: plan.price + 5000,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-[#E5D5DF] hover:bg-slate-50"
                            >
                              +5k Price
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                apiCall(`/api/admin/plans/${plan.id}`, 'PUT', {
                                  duration_days: plan.duration_days + 30,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-[#E5D5DF] hover:bg-slate-50"
                            >
                              +30 Days
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-[#F2E6EC]">
                      <input
                        type="text"
                        placeholder="New Plan Name (ID)"
                        value={planForm.name_id}
                        onChange={(e) => setPlanForm({ ...planForm, name_id: e.target.value })}
                        className="text-xs px-3 py-2 rounded-lg border border-[#E5D5DF]"
                      />
                      <input
                        type="number"
                        placeholder="Price"
                        value={planForm.price}
                        onChange={(e) =>
                          setPlanForm({ ...planForm, price: Number(e.target.value) })
                        }
                        className="w-28 text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] font-mono"
                      />
                      <input
                        type="number"
                        placeholder="Days"
                        value={planForm.duration_days}
                        onChange={(e) =>
                          setPlanForm({ ...planForm, duration_days: Number(e.target.value) })
                        }
                        className="w-24 text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] font-mono"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          apiCall('/api/admin/plans', 'POST', planForm).then(() =>
                            showNotice('Subscription plan created.')
                          )
                        }
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#C95D84] text-white"
                      >
                        Add Plan
                      </button>
                    </div>
                  </div>

                  <div className="bg-white border border-[#EDE0E7] rounded-2xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-[#F2E6EC]">
                      <h3 className="text-sm font-bold text-slate-900">
                        User Subscription Requests (Pending / Active / Expired / Rejected)
                      </h3>
                    </div>
                    <div className="divide-y divide-[#F2E6EC]">
                      {data.subscriptions.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500">
                          No subscription requests yet.
                        </div>
                      ) : (
                        data.subscriptions.map((s) => (
                          <div
                            key={s.id}
                            className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                          >
                            <div className="space-y-0.5">
                              <p className="font-semibold text-slate-900">
                                {s.sub_code} · @{s.user_username || s.user_telegram_id} ·{' '}
                                {s.plan_name}
                              </p>
                              <p className="text-slate-500 font-mono tabular-nums">
                                Rp {Math.round(s.amount).toLocaleString('id-ID')} · Status:{' '}
                                <span className="font-semibold text-slate-800">{s.status}</span>
                                {s.expires_at ? ` · Expires ${s.expires_at.slice(0, 10)}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              {s.status !== 'Active' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    apiCall(`/api/admin/subscriptions/${s.id}/activate`, 'POST')
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-[#16A34A] text-white font-semibold"
                                >
                                  Activate
                                </button>
                              )}
                              {s.status === 'Pending' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    apiCall(`/api/admin/subscriptions/${s.id}/reject`, 'POST')
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-semibold"
                                >
                                  Reject
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 5. CLONE BOT VIP */}
              {section === 'clones' && (
                <div className="bg-white border border-[#EDE0E7] rounded-2xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#F2E6EC]">
                    <h3 className="text-sm font-bold text-slate-900">
                      Isolated Clone Bot VIP Instances
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Tokens are encrypted with AES-256-GCM and masked. Approving spins up an isolated Telegraf bot &amp; separate SQLite DB.
                    </p>
                  </div>
                  <div className="divide-y divide-[#F2E6EC]">
                    {data.clones.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        No Clone Bot VIP requests yet. Submit a token via 🤖 Clone Bot VIP in the Bot Preview.
                      </div>
                    ) : (
                      data.clones.map((c) => (
                        <div
                          key={c.id}
                          className="p-5 flex flex-wrap items-center justify-between gap-4 text-xs"
                        >
                          <div className="space-y-1">
                            <p className="text-sm font-semibold text-slate-900">
                              {c.clone_code} · @{c.bot_username}
                            </p>
                            <p className="text-slate-500 font-mono tabular-nums">
                              Owner: @{c.owner_username || c.owner_telegram_id} · Token:{' '}
                              {c.token_masked} · Status: {c.status}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {c.status !== 'Active' && (
                              <button
                                type="button"
                                onClick={() =>
                                  apiCall(`/api/admin/clones/${c.id}/status`, 'POST', {
                                    status: 'Active',
                                  }).then(() => showNotice(`Clone ${c.clone_code} activated!`))
                                }
                                className="px-3 py-1.5 rounded-lg bg-[#16A34A] text-white font-semibold"
                              >
                                Approve &amp; Boot
                              </button>
                            )}
                            {c.status === 'Active' && (
                              <button
                                type="button"
                                onClick={() =>
                                  apiCall(`/api/admin/clones/${c.id}/status`, 'POST', {
                                    status: 'Disabled',
                                  }).then(() => showNotice(`Clone ${c.clone_code} disabled.`))
                                }
                                className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 font-semibold"
                              >
                                Disable Clone
                              </button>
                            )}
                            {c.status === 'Pending' && (
                              <button
                                type="button"
                                onClick={() =>
                                  apiCall(`/api/admin/clones/${c.id}/status`, 'POST', {
                                    status: 'Rejected',
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-semibold"
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* 6. BROADCAST SCHEDULER */}
              {section === 'broadcast' && (
                <div className="space-y-6">
                  <div className="bg-white border border-[#EDE0E7] rounded-2xl p-6 space-y-4">
                    <h3 className="text-sm font-bold text-slate-900">
                      Jadwal & Pengaturan Siaran Produk
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Interval Otomatis
                        </label>
                        <select
                          value={settingsDraft.broadcast_interval_hours || '0'}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              broadcast_interval_hours: e.target.value,
                            })
                          }
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                        >
                          <option value="0">Mati (Manual Saja)</option>
                          <option value="2">Setiap 2 Jam</option>
                          <option value="4">Setiap 4 Jam</option>
                          <option value="6">Setiap 6 Jam</option>
                          <option value="8">Setiap 8 Jam</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Tujuan Grup / Channel
                        </label>
                        <select
                          value={settingsDraft.broadcast_target_chat_id || 'all'}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              broadcast_target_chat_id: e.target.value,
                            })
                          }
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                        >
                          <option value="all">
                            Semua Grup & Channel ({data.groups.length})
                          </option>
                          {data.groups.map((g) => (
                            <option key={g.chat_id} value={g.chat_id}>
                              [{g.type === 'channel' ? 'Channel' : 'Grup'}] {g.title} ({g.chat_id})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Produk yang Disiarkan
                        </label>
                        <select
                          value={settingsDraft.broadcast_product_id || 'auto'}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              broadcast_product_id: e.target.value,
                            })
                          }
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                        >
                          <option value="auto">Putar Otomatis Semua Produk</option>
                          {data.products
                            .filter((p) => p.is_active && p.stock > 0)
                            .map((p) => (
                              <option key={p.id} value={String(p.id)}>
                                {p.name_id} (Stok: {p.stock})
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[#F2E6EC] space-y-4">
                      <div>
                        <h4 className="text-xs font-bold text-slate-900">
                          Ubah Teks, Deskripsi, Tombol &amp; Foto/GIF Iklan Siaran
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Kosongkan kolom jika ingin memakai data otomatis dari produk. Anda juga dapat memakai variabel{' '}
                          <code className="font-mono text-[#B84D74]">{'{name}'}</code>,{' '}
                          <code className="font-mono text-[#B84D74]">{'{price}'}</code>,{' '}
                          <code className="font-mono text-[#B84D74]">{'{stock}'}</code>,{' '}
                          <code className="font-mono text-[#B84D74]">{'{desc}'}</code>, atau{' '}
                          <code className="font-mono text-[#B84D74]">{'{seller}'}</code>.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            Header / Judul Atas Iklan (ketik &quot;-&quot; untuk sembunyikan)
                          </label>
                          <input
                            type="text"
                            value={settingsDraft.broadcast_header_text || ''}
                            onChange={(e) =>
                              setSettingsDraft({
                                ...settingsDraft,
                                broadcast_header_text: e.target.value,
                              })
                            }
                            placeholder="📢 [YueStBot Auto Broadcast]"
                            className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            Judul Promo / Nama Produk Kustom (opsional)
                          </label>
                          <input
                            type="text"
                            value={settingsDraft.broadcast_custom_title || ''}
                            onChange={(e) =>
                              setSettingsDraft({
                                ...settingsDraft,
                                broadcast_custom_title: e.target.value,
                              })
                            }
                            placeholder="Otomatis ikuti nama produk jika kosong"
                            className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            Teks Deskripsi / Isi Pesan Siaran
                          </label>
                          <textarea
                            rows={3}
                            value={settingsDraft.broadcast_custom_description || ''}
                            onChange={(e) =>
                              setSettingsDraft({
                                ...settingsDraft,
                                broadcast_custom_description: e.target.value,
                              })
                            }
                            placeholder="Tulis teks iklan / deskripsi promo bebas di sini (kosongkan untuk memakai deskripsi produk)..."
                            className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            Teks Tombol Beli (CTA)
                          </label>
                          <input
                            type="text"
                            value={settingsDraft.broadcast_button_text || ''}
                            onChange={(e) =>
                              setSettingsDraft({
                                ...settingsDraft,
                                broadcast_button_text: e.target.value,
                              })
                            }
                            placeholder="⚡ Beli Sekarang (QRIS)"
                            className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            Foto / GIF Khusus Siaran (opsional)
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={settingsDraft.broadcast_custom_image || ''}
                              onChange={(e) =>
                                setSettingsDraft({
                                  ...settingsDraft,
                                  broadcast_custom_image: e.target.value,
                                })
                              }
                              placeholder="Kosongkan untuk pakai foto/GIF produk"
                              className="flex-1 text-xs font-mono px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                            />
                            <label className="px-3 py-2 text-xs font-medium rounded-lg bg-[#EEF6FD] text-[#376391] cursor-pointer whitespace-nowrap">
                              Upload Foto/GIF
                              <input
                                type="file"
                                accept="image/*,image/gif,.gif,video/mp4"
                                className="hidden"
                                onChange={(e) =>
                                  handleFileUpload(e.target.files?.[0], (url) =>
                                    setSettingsDraft({
                                      ...settingsDraft,
                                      broadcast_custom_image: url,
                                    })
                                  )
                                }
                              />
                            </label>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          apiCall('/api/admin/settings', 'PUT', {
                            broadcast_interval_hours: settingsDraft.broadcast_interval_hours,
                            broadcast_target_chat_id: settingsDraft.broadcast_target_chat_id,
                            broadcast_product_id: settingsDraft.broadcast_product_id || 'auto',
                            broadcast_header_text: settingsDraft.broadcast_header_text || '',
                            broadcast_custom_title: settingsDraft.broadcast_custom_title || '',
                            broadcast_custom_description:
                              settingsDraft.broadcast_custom_description || '',
                            broadcast_button_text: settingsDraft.broadcast_button_text || '',
                            broadcast_custom_image: settingsDraft.broadcast_custom_image || '',
                          }).then(() => showNotice('Pengaturan & teks siaran disimpan.'))
                        }
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#C95D84] text-white"
                      >
                        Simpan Pengaturan &amp; Teks Siaran
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          apiCall('/api/admin/broadcast/send-now', 'POST', {
                            productId:
                              settingsDraft.broadcast_product_id &&
                              settingsDraft.broadcast_product_id !== 'auto'
                                ? Number(settingsDraft.broadcast_product_id)
                                : undefined,
                          }).then((r) =>
                            showNotice(`Siaran dikirim: ${r.productName || 'Selesai'}`)
                          )
                        }
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#5A8DC2] text-white"
                      >
                        Kirim Siaran Sekarang
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsDraft({
                            ...settingsDraft,
                            broadcast_header_text: '',
                            broadcast_custom_title: '',
                            broadcast_custom_description: '',
                            broadcast_button_text: '',
                            broadcast_custom_image: '',
                          });
                          apiCall('/api/admin/settings', 'PUT', {
                            broadcast_header_text: '',
                            broadcast_custom_title: '',
                            broadcast_custom_description: '',
                            broadcast_button_text: '',
                            broadcast_custom_image: '',
                          }).then(() => showNotice('Teks siaran dikembalikan ke default produk.'));
                        }}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-white border border-[#E5D5DF] text-slate-700 hover:bg-slate-50"
                      >
                        Reset Teks Default
                      </button>
                    </div>
                  </div>

                  {/* Target Groups & Channels Manager */}
                  <div className="bg-white border border-[#EDE0E7] rounded-2xl p-6 space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Tambah & Kelola Grup / Channel Tujuan
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Masukkan @username Channel publik atau ID Grup/Channel (-100...). Pastikan bot sudah menjadi Admin di tujuan tersebut.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                      <input
                        type="text"
                        value={targetForm.chatId}
                        onChange={(e) => setTargetForm({ ...targetForm, chatId: e.target.value })}
                        placeholder="@channel_anda atau -1001234567890"
                        className="text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB] font-mono"
                      />
                      <input
                        type="text"
                        value={targetForm.title}
                        onChange={(e) => setTargetForm({ ...targetForm, title: e.target.value })}
                        placeholder="Nama Grup / Channel (opsional)"
                        className="text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                      />
                      <select
                        value={targetForm.type}
                        onChange={(e) =>
                          setTargetForm({
                            ...targetForm,
                            type: e.target.value as 'channel' | 'supergroup',
                          })
                        }
                        className="text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                      >
                        <option value="channel">Channel Telegram</option>
                        <option value="supergroup">Grup Telegram</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (!targetForm.chatId.trim()) {
                            showNotice('Isi @username channel atau ID -100... terlebih dahulu.');
                            return;
                          }
                          apiCall('/api/admin/groups', 'POST', {
                            chatId: targetForm.chatId.trim(),
                            title: targetForm.title.trim(),
                            type: targetForm.type,
                            setAsTarget: true,
                          })
                            .then(() => {
                              setTargetForm({ chatId: '', title: '', type: 'channel' });
                              showNotice('Tujuan Grup/Channel ditambahkan & dipilih sebagai target.');
                            })
                            .catch((err) => showNotice(err.message));
                        }}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#C95D84] text-white"
                      >
                        + Tambah & Pilih Tujuan
                      </button>
                    </div>

                    <div className="divide-y divide-[#F2E6EC] border border-[#F2E6EC] rounded-xl overflow-hidden">
                      {data.groups.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          Belum ada Grup atau Channel terdaftar. Tambahkan di atas atau jadikan bot Admin di Telegram.
                        </div>
                      ) : (
                        data.groups.map((g) => {
                          const isSelected =
                            (settingsDraft.broadcast_target_chat_id || 'all') === g.chat_id;
                          return (
                            <div
                              key={g.chat_id}
                              className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-[#FDFBFC]"
                            >
                              <div>
                                <div className="text-xs font-semibold text-slate-900">
                                  {g.title}
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono">
                                  {g.type === 'channel' ? 'Channel' : 'Grup'} · {g.chat_id}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    apiCall('/api/admin/settings', 'PUT', {
                                      broadcast_target_chat_id: g.chat_id,
                                    }).then(() =>
                                      showNotice(`Target siaran diatur ke ${g.title}.`)
                                    )
                                  }
                                  className={`px-3 py-1.5 text-[11px] font-semibold rounded-lg border ${
                                    isSelected
                                      ? 'bg-[#EEF6FD] text-[#2F669E] border-[#B6D5F4]'
                                      : 'bg-white text-slate-700 border-[#E5D5DF]'
                                  }`}
                                >
                                  {isSelected ? '✓ Target Aktif' : 'Jadikan Tujuan'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    apiCall(
                                      `/api/admin/groups/${encodeURIComponent(g.chat_id)}`,
                                      'DELETE'
                                    ).then(() => showNotice('Tujuan siaran dihapus.'))
                                  }
                                  className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-white text-rose-700 border border-rose-200"
                                >
                                  Hapus
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="bg-white border border-[#EDE0E7] rounded-2xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-[#F2E6EC]">
                      <h3 className="text-sm font-bold text-slate-900">Broadcast History</h3>
                    </div>
                    <div className="divide-y divide-[#F2E6EC]">
                      {data.broadcastLogs.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500">
                          No broadcasts sent yet.
                        </div>
                      ) : (
                        data.broadcastLogs.map((b) => (
                          <div
                            key={b.id}
                            className="px-6 py-3 flex items-center justify-between text-xs"
                          >
                            <span className="font-medium text-slate-900">{b.product_name}</span>
                            <span className="text-slate-500 font-mono tabular-nums">
                              Chat {b.target_chat_id} · {b.status} ·{' '}
                              {b.sent_at.slice(0, 16).replace('T', ' ')}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 7. GROUP MODERATION */}
              {section === 'groups' && (
                <div className="space-y-6">
                  <div className="bg-white border border-[#EDE0E7] rounded-2xl p-6 space-y-4">
                    <h3 className="text-sm font-bold text-slate-900">Issue / Reset User Warn</h3>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={warnForm.userUsername}
                        onChange={(e) =>
                          setWarnForm({ ...warnForm, userUsername: e.target.value })
                        }
                        placeholder="Username"
                        className="text-xs px-3 py-2 rounded-lg border border-[#E5D5DF]"
                      />
                      <input
                        type="text"
                        value={warnForm.userTelegramId}
                        onChange={(e) =>
                          setWarnForm({ ...warnForm, userTelegramId: e.target.value })
                        }
                        placeholder="Telegram ID"
                        className="text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] font-mono"
                      />
                      <input
                        type="text"
                        value={warnForm.reason}
                        onChange={(e) => setWarnForm({ ...warnForm, reason: e.target.value })}
                        placeholder="Reason"
                        className="flex-1 text-xs px-3 py-2 rounded-lg border border-[#E5D5DF]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          apiCall('/api/admin/groups/warn', 'POST', warnForm).then(() =>
                            showNotice('Warn issued.')
                          )
                        }
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-600 text-white"
                      >
                        Warn User
                      </button>
                    </div>
                  </div>

                  <div className="bg-white border border-[#EDE0E7] rounded-2xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-[#F2E6EC]">
                      <h3 className="text-sm font-bold text-slate-900">Group Warn Records</h3>
                    </div>
                    <div className="divide-y divide-[#F2E6EC]">
                      {data.groupWarns.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500">
                          No group warnings logged yet.
                        </div>
                      ) : (
                        data.groupWarns.map((w) => (
                          <div
                            key={w.id}
                            className="px-6 py-3 flex items-center justify-between text-xs"
                          >
                            <div>
                              <p className="font-semibold text-slate-900">
                                @{w.user_username || w.user_telegram_id} · {w.chat_title}
                              </p>
                              <p className="text-slate-500">
                                Warns: <span className="font-mono font-semibold">{w.warn_count}</span>{' '}
                                · {w.last_reason}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                apiCall('/api/admin/groups/reset-warn', 'POST', {
                                  chatId: w.chat_id,
                                  userTelegramId: w.user_telegram_id,
                                })
                              }
                              className="px-3 py-1.5 rounded-lg border border-[#E5D5DF] hover:bg-slate-50"
                            >
                              Reset to 0
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 8. CUSTOMERS */}
              {section === 'customers' && (
                <div className="bg-white border border-[#EDE0E7] rounded-2xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#F2E6EC]">
                    <h3 className="text-sm font-bold text-slate-900">Registered Customers</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FBF6F8] text-slate-500 border-b border-[#F2E6EC]">
                        <tr>
                          <th className="py-3 px-4 font-medium">Telegram ID</th>
                          <th className="py-3 px-4 font-medium">Customer</th>
                          <th className="py-3 px-4 font-medium">Lang</th>
                          <th className="py-3 px-4 font-medium text-right">Orders</th>
                          <th className="py-3 px-4 font-medium text-right">Total Spent</th>
                          <th className="py-3 px-4 font-medium text-right">Access</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F2E6EC]">
                        {data.customers.map((u) => (
                          <tr key={u.telegram_id}>
                            <td className="py-3 px-4 font-mono tabular-nums">{u.telegram_id}</td>
                            <td className="py-3 px-4">
                              <span className="font-medium text-slate-900">{u.full_name}</span>{' '}
                              <span className="text-slate-500">@{u.username}</span>
                            </td>
                            <td className="py-3 px-4 uppercase">{u.language}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {u.order_count}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              Rp {Math.round(u.total_spent).toLocaleString('id-ID')}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  apiCall(`/api/admin/customers/${u.telegram_id}/ban`, 'POST', {
                                    banned: !u.is_banned,
                                  })
                                }
                                className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                                  u.is_banned
                                    ? 'bg-rose-50 text-rose-700'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                }`}
                              >
                                {u.is_banned ? 'Unban' : 'Ban'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 9. BAHASA, QRIS & GAMBAR */}
              {section === 'settings' && (
                <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    apiCall('/api/admin/settings', 'PUT', {
                      ...settingsDraft,
                      apply_language_to_all: applyLangToAll,
                    }).then(() =>
                      showNotice('Pengaturan bahasa, QRIS, dan gambar halaman berhasil disimpan.')
                    );
                  }}
                  className="space-y-6"
                >
                  {/* Bahasa & Info Toko */}
                  <div className="bg-white border border-[#EDE0E7] rounded-2xl p-6 space-y-5">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Pengaturan Bahasa, QRIS &amp; Identitas Toko
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Atur bahasa utama bot (ID / EN), username penjual untuk konfirmasi, dan payload QRIS.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Bahasa Utama Bot (Default Language)
                        </label>
                        <select
                          value={settingsDraft.default_language || 'id'}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, default_language: e.target.value })
                          }
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                        >
                          <option value="id">🇮🇩 Bahasa Indonesia (ID)</option>
                          <option value="en">🇬🇧 English (EN)</option>
                        </select>
                        <label className="mt-2 inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={applyLangToAll}
                            onChange={(e) => setApplyLangToAll(e.target.checked)}
                            className="rounded border-[#E5D5DF] text-[#C95D84]"
                          />
                          <span>Terapkan ke semua pengguna saat disimpan</span>
                        </label>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Nama Bot (Display Name)
                        </label>
                        <input
                          type="text"
                          value={settingsDraft.bot_name || ''}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, bot_name: e.target.value })
                          }
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Username Penjual / Admin Konfirmasi
                        </label>
                        <input
                          type="text"
                          value={settingsDraft.seller_username || ''}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, seller_username: e.target.value })
                          }
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Biaya Clone Bot VIP (IDR)
                        </label>
                        <input
                          type="number"
                          value={settingsDraft.clone_price || '75000'}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, clone_price: e.target.value })
                          }
                          className="w-full text-xs font-mono px-3 py-2 rounded-lg border border-[#E5D5DF]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          QRIS EMV String Payload
                        </label>
                        <input
                          type="text"
                          value={settingsDraft.qris_payload || ''}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, qris_payload: e.target.value })
                          }
                          className="w-full text-xs font-mono px-3 py-2 rounded-lg border border-[#E5D5DF]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Gambar QRIS Custom (opsional)
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={settingsDraft.qris_image_url || ''}
                            onChange={(e) =>
                              setSettingsDraft({ ...settingsDraft, qris_image_url: e.target.value })
                            }
                            className="flex-1 text-xs px-3 py-2 rounded-lg border border-[#E5D5DF]"
                          />
                          <label className="px-3 py-2 text-xs font-medium rounded-lg bg-[#EEF6FD] text-[#376391] cursor-pointer whitespace-nowrap">
                            Upload QRIS / GIF
                            <input
                              type="file"
                              accept="image/*,image/gif,.gif,video/mp4"
                              className="hidden"
                              onChange={(e) =>
                                handleFileUpload(e.target.files?.[0], (url) =>
                                  setSettingsDraft({ ...settingsDraft, qris_image_url: url })
                                )
                              }
                            />
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Bilingual Captions */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[#F2E6EC]">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Teks Sambutan /start (Indonesia)
                        </label>
                        <textarea
                          rows={2}
                          value={settingsDraft.welcome_caption_id || ''}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              welcome_caption_id: e.target.value,
                            })
                          }
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Welcome Caption /start (English)
                        </label>
                        <textarea
                          rows={2}
                          value={settingsDraft.welcome_caption_en || ''}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              welcome_caption_en: e.target.value,
                            })
                          }
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Pesan Welcome Grup (ID) — gunakan {'{user}'} &amp; {'{group}'}
                        </label>
                        <textarea
                          rows={2}
                          value={settingsDraft.group_welcome_caption_id || ''}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              group_welcome_caption_id: e.target.value,
                            })
                          }
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Pesan Goodbye Grup (ID) — gunakan {'{user}'} &amp; {'{group}'}
                        </label>
                        <textarea
                          rows={2}
                          value={settingsDraft.group_goodbye_caption_id || ''}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              group_goodbye_caption_id: e.target.value,
                            })
                          }
                          className="w-full text-xs px-3 py-2 rounded-lg border border-[#E5D5DF]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Gambar Awal /start & Semua Halaman Bot */}
                  <div className="bg-white border border-[#EDE0E7] rounded-2xl p-6 space-y-5">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Gambar / GIF Awal (/start) &amp; Semua Halaman Bot
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Mendukung JPG, PNG, WEBP, maupun GIF animasi. Anda dapat memilih preset, menempelkan URL (.gif/.jpg/.png), atau mengunggah file langsung dari perangkat.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {[
                        { key: 'welcome_image', label: 'Gambar / GIF Awal /start (Menu Utama)' },
                        { key: 'shop_image', label: 'Gambar / GIF Menu Shop / Kategori' },
                        { key: 'orders_image', label: 'Gambar / GIF Menu My Orders & Pengiriman' },
                        { key: 'profile_image', label: 'Gambar / GIF Menu My Profile' },
                        { key: 'language_image', label: 'Gambar / GIF Menu Bahasa (Language)' },
                        { key: 'vip_image', label: 'Gambar / GIF Langganan VIP & Clone Bot' },
                        { key: 'contact_image', label: 'Gambar / GIF Menu Contact Admin' },
                        { key: 'group_welcome_image', label: 'Gambar / GIF Welcome Grup' },
                        { key: 'group_goodbye_image', label: 'Gambar / GIF Goodbye Grup' },
                      ].map((slot) => (
                        <div
                          key={slot.key}
                          className="border border-[#EDE0E7] rounded-xl p-3.5 bg-[#FDFBFC] flex gap-3.5 items-start"
                        >
                          <SafeImage
                            src={settingsDraft[slot.key] || ''}
                            alt={slot.label}
                            className="w-20 h-16 rounded-lg object-cover border border-[#E5D5DF] shrink-0"
                          />
                          <div className="flex-1 min-w-0 space-y-2">
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {slot.label}
                            </p>
                            <div className="flex gap-1.5">
                              <select
                                value={
                                  IMAGE_PRESETS.some((p) => p.url === settingsDraft[slot.key])
                                    ? settingsDraft[slot.key]
                                    : ''
                                }
                                onChange={(e) => {
                                  if (e.target.value) {
                                    setSettingsDraft({
                                      ...settingsDraft,
                                      [slot.key]: e.target.value,
                                    });
                                  }
                                }}
                                className="flex-1 min-w-0 text-[11px] px-2 py-1.5 rounded-lg border border-[#E5D5DF] bg-white"
                              >
                                <option value="">Custom / Upload / GIF</option>
                                {IMAGE_PRESETS.map((p) => (
                                  <option key={p.url} value={p.url}>
                                    {p.label}
                                  </option>
                                ))}
                              </select>
                              <label className="px-2.5 py-1.5 text-[11px] font-semibold rounded-lg bg-[#FDF1F6] hover:bg-[#FAE4ED] text-[#B84D74] border border-[#F3D5E1] cursor-pointer whitespace-nowrap shrink-0">
                                Upload / GIF
                                <input
                                  type="file"
                                  accept="image/*,image/gif,.gif,video/mp4"
                                  className="hidden"
                                  onChange={(e) =>
                                    handleFileUpload(e.target.files?.[0], (url) =>
                                      setSettingsDraft({ ...settingsDraft, [slot.key]: url })
                                    )
                                  }
                                />
                              </label>
                            </div>
                            <input
                              type="text"
                              value={settingsDraft[slot.key] || ''}
                              onChange={(e) =>
                                setSettingsDraft({ ...settingsDraft, [slot.key]: e.target.value })
                              }
                              placeholder="https://...gif atau upload file"
                              className="w-full text-[11px] font-mono px-2 py-1 rounded-md border border-[#E5D5DF] bg-white text-slate-600"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#C95D84] hover:bg-[#B84D74] text-white"
                  >
                    Simpan Pengaturan Bahasa &amp; Gambar
                  </button>
                </form>

                <div className="bg-white border border-[#EDE0E7] rounded-2xl p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Token Bot Telegram Permanen (SQLite)
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Tempel token dari @BotFather satu kali. Token dienkripsi AES-256-GCM di server dan tersimpan permanen di SQLite sehingga bot otomatis online saat restart tanpa perlu mengatur file .env.
                      </p>
                    </div>
                    <div className="text-xs font-mono px-3 py-1.5 rounded-lg border border-[#EDE0E7] bg-[#FDF9FB]">
                      {data.runtime?.mainRunning
                        ? `Online: @${data.runtime.mainUsername}`
                        : 'Belum terhubung'}
                    </div>
                  </div>

                  {settingsDraft.main_bot_token_masked && (
                    <div className="text-xs text-slate-600 bg-[#F4F8FC] border border-[#D7E8F8] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Token tersimpan permanen:{' '}
                        <code className="font-mono font-semibold text-slate-900">
                          {settingsDraft.main_bot_token_masked}
                        </code>
                      </span>
                      <button
                        type="button"
                        disabled={botTokenBusy}
                        onClick={async () => {
                          setBotTokenBusy(true);
                          try {
                            await apiCall('/api/admin/bot-token', 'DELETE');
                            showNotice('Token tersimpan dihapus.');
                          } catch (err: any) {
                            showNotice(err.message);
                          } finally {
                            setBotTokenBusy(false);
                          }
                        }}
                        className="px-3 py-1 text-[11px] font-semibold rounded-md bg-white text-rose-700 border border-rose-200 hover:bg-rose-50"
                      >
                        Hapus Token Tersimpan
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3">
                    <input
                      type="password"
                      placeholder="123456789:ABCdefGHIjklMNOpqrsTUVwxyz"
                      value={botTokenInput}
                      onChange={(e) => setBotTokenInput(e.target.value)}
                      className="flex-1 min-w-[260px] text-xs font-mono px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                    />
                    <button
                      type="button"
                      disabled={botTokenBusy || !botTokenInput.trim()}
                      onClick={async () => {
                        setBotTokenBusy(true);
                        try {
                          const res = await apiCall('/api/admin/bot-token', 'POST', {
                            token: botTokenInput.trim(),
                          });
                          setBotTokenInput('');
                          showNotice(
                            `Token @${res.botUsername} disimpan permanen & bot langsung aktif!`
                          );
                        } catch (err: any) {
                          showNotice(err.message);
                        } finally {
                          setBotTokenBusy(false);
                        }
                      }}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#C95D84] hover:bg-[#B84D74] disabled:opacity-50 text-white"
                    >
                      {botTokenBusy ? 'Memverifikasi...' : 'Simpan & Aktifkan Bot Permanen'}
                    </button>
                  </div>
                </div>

                <div className="bg-white border border-[#EDE0E7] rounded-2xl p-6 space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Password Admin Permanen (SQLite)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Password tersimpan permanen dalam bentuk hash aman di database SQLite tanpa perlu mengatur env variable tambahan.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <input
                      type="password"
                      placeholder="Password saat ini"
                      value={pwdForm.currentPassword}
                      onChange={(e) =>
                        setPwdForm({ ...pwdForm, currentPassword: e.target.value })
                      }
                      className="text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                    />
                    <input
                      type="password"
                      placeholder="Password baru (min. 6 karakter)"
                      value={pwdForm.newPassword}
                      onChange={(e) =>
                        setPwdForm({ ...pwdForm, newPassword: e.target.value })
                      }
                      className="text-xs px-3 py-2 rounded-lg border border-[#E5D5DF] bg-[#FDF9FB]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        apiCall('/api/admin/auth/change-password', 'POST', pwdForm)
                          .then(() => {
                            setPwdForm({ currentPassword: '', newPassword: '' });
                            showNotice('Password admin berhasil diperbarui secara permanen.');
                          })
                          .catch((err) => showNotice(err.message))
                      }
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#5A8DC2] hover:bg-[#4979AC] text-white"
                    >
                      Ubah Password Admin
                    </button>
                  </div>
                </div>
                </>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};
