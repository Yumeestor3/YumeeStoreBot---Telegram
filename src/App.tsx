import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { BotSimulator } from './components/BotSimulator.tsx';
import { TermuxGuide } from './components/TermuxGuide.tsx';

type AppTab = 'preview' | 'admin' | 'termux';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('preview');
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [overview, setOverview] = useState<any>(null);

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/public/overview');
      if (res.ok) {
        const json = await res.json();
        setOverview(json);
      }
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FDF8FA] text-slate-900">
      {/* 3-Zone Top Bar Contract */}
      <header className="bg-white/90 backdrop-blur-sm border-b border-[#EDE0E7] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('preview')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            YueStBot
          </button>

          {/* Zone 2: Single-Line Navigation Links */}
          <nav className="flex items-center gap-6 text-sm font-medium text-slate-600 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'preview'
                  ? 'border-[#C95D84] text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Bot Preview
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'admin'
                  ? 'border-[#C95D84] text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Admin Console
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('termux')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'termux'
                  ? 'border-[#C95D84] text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Export &amp; Hosting
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            {adminToken ? (
              <button
                type="button"
                onClick={() => setAdminToken(null)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#EEF6FD] hover:bg-[#DCEBFA] text-[#376391] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab(activeTab === 'admin' ? 'preview' : 'admin')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#C95D84] hover:bg-[#B84D74] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {activeTab === 'admin' ? 'Open Bot Preview' : 'Open Admin'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1">
        {activeTab === 'preview' && (
          <BotSimulator overview={overview} onRefreshOverview={loadOverview} />
        )}
        {activeTab === 'admin' && (
          <AdminDashboard
            adminToken={adminToken}
            onSetAdminToken={setAdminToken}
            onOverviewChanged={loadOverview}
          />
        )}
        {activeTab === 'termux' && (
          <TermuxGuide
            runtime={
              overview?.runtime || {
                mainRunning: false,
                mainUsername: 'YueStBot',
                mainError: '',
                activeCloneCount: 0,
              }
            }
            adminUsername={overview?.adminUsername || 'yumee_yue'}
          />
        )}
      </div>

      {/* Quiet Footer */}
      <footer className="border-t border-[#EDE0E7] bg-white py-5 px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>YueStBot · YuStoreBot Digital Store</span>
          <span>Admin: @{overview?.adminUsername || 'yumee_yue'} · Telegraf &amp; SQLite</span>
        </div>
      </footer>
    </div>
  );
}
