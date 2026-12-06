import React from 'react';
import { Cloud, Download, GitBranch, Server, ShieldCheck, Smartphone } from 'lucide-react';

interface TermuxGuideProps {
  runtime: {
    mainRunning: boolean;
    mainUsername: string;
    mainError: string;
    activeCloneCount: number;
  };
  adminUsername: string;
}

export const TermuxGuide: React.FC<TermuxGuideProps> = ({ runtime, adminUsername }) => {
  return (
    <div className="max-w-5xl mx-auto px-6 py-10 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-[#B84D74]">Export GitHub &amp; Cloud Hosting</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance">
            Unduh Kode, Push ke GitHub &amp; Hosting Cloud 24 Jam
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Siap langsung di-deploy ke Railway, Render, Fly.io, atau VPS Docker dengan database SQLite permanen (<code className="font-mono text-xs bg-[#F3E9EE] px-1.5 py-0.5 rounded">node:sqlite</code>) tanpa perlu Termux.
          </p>
        </div>

        <a
          href="/api/export-source"
          download="yuestbot-source.tar.gz"
          className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-[#C95D84] hover:bg-[#B84D74] text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Unduh Semua Kode (.tar.gz)</span>
        </a>
      </div>

      {/* Runtime summary row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-[#EDE0E7] rounded-xl p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Server className="w-4 h-4 text-[#5A8DC2]" />
            <span>Status Bot Telegram</span>
          </div>
          <div className="text-base font-semibold text-slate-900">
            {runtime.mainRunning ? `Online (@${runtime.mainUsername})` : 'Mode Preview & Console'}
          </div>
          <p className="text-xs text-slate-500">
            {runtime.mainRunning
              ? 'Terhubung ke Telegram Bot API.'
              : 'Tambahkan BOT_TOKEN di Environment Variables hosting Anda untuk mengaktifkan polling Telegram.'}
          </p>
        </div>

        <div className="bg-white border border-[#EDE0E7] rounded-xl p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Smartphone className="w-4 h-4 text-[#C95D84]" />
            <span>Clone Bot Terisolasi</span>
          </div>
          <div className="text-base font-semibold text-slate-900 tabular-nums">
            {runtime.activeCloneCount} Instance Aktif
          </div>
          <p className="text-xs text-slate-500">
            Setiap Clone Bot VIP berjalan di proses Telegraf dan file SQLite terpisah.
          </p>
        </div>

        <div className="bg-white border border-[#EDE0E7] rounded-xl p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-[#5A8DC2]" />
            <span>Admin Utama</span>
          </div>
          <div className="text-base font-semibold text-slate-900">@{adminUsername}</div>
          <p className="text-xs text-slate-500">
            Mengelola verifikasi QRIS, langganan VIP, Clone Bot, dan siaran otomatis.
          </p>
        </div>
      </div>

      {/* GitHub Export & Cloud Hosting Steps */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-[#EDE0E7] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EDE0E7] bg-[#FBF4F7] flex items-center gap-2.5">
            <GitBranch className="w-4 h-4 text-[#B84D74]" />
            <h2 className="text-sm font-semibold text-slate-900">1. Export / Push ke GitHub</h2>
          </div>
          <div className="p-6 space-y-4 text-xs text-slate-700 leading-relaxed">
            <p>
              Anda dapat menekan tombol <strong>Unduh Semua Kode (.tar.gz)</strong> di atas (atau ikon Export / GitHub di toolbar AI Studio), lalu ekstrak dan push ke repositori GitHub Anda:
            </p>
            <pre className="bg-slate-900 text-slate-100 rounded-lg p-4 text-[11px] font-mono overflow-x-auto leading-relaxed">
{`mkdir yuestbot && tar -xzf yuestbot-source.tar.gz -C yuestbot
cd yuestbot
git init
git add .
git commit -m "Initial YueStBot / YuStoreBot"
git branch -M main
git remote add origin https://github.com/USERNAME/yuestbot.git
git push -u origin main`}
            </pre>
            <p className="text-slate-500">
              Arsip kode sudah mengecualikan file rahasia (<code className="font-mono">.env</code>) dan database lokal agar aman dipublikasikan ke GitHub.
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#EDE0E7] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EDE0E7] bg-[#F4F8FC] flex items-center gap-2.5">
            <Cloud className="w-4 h-4 text-[#5A8DC2]" />
            <h2 className="text-sm font-semibold text-slate-900">2. Hosting di Railway / Render / VPS</h2>
          </div>
          <div className="p-6 space-y-4 text-xs text-slate-700 leading-relaxed">
            <p>
              Hubungkan repositori GitHub Anda ke layanan cloud Node.js 22+ atau Docker (file <code className="font-mono">Dockerfile</code> sudah tersedia):
            </p>
            <div className="space-y-2 bg-[#FDFBFC] border border-[#EDE0E7] rounded-lg p-3.5 font-mono text-[11px]">
              <p><span className="text-slate-500">Build Command:</span> npm install &amp;&amp; npm run build</p>
              <p><span className="text-slate-500">Start Command:</span> npm start</p>
              <p><span className="text-slate-500">Persistent Volume:</span> /app/data</p>
            </div>
            <div className="space-y-1.5">
              <p className="font-semibold text-slate-900">Environment Variables (hanya BOT_TOKEN yang wajib):</p>
              <pre className="bg-slate-900 text-slate-100 rounded-lg p-3.5 text-[11px] font-mono overflow-x-auto leading-relaxed">
{`BOT_TOKEN=token_dari_botfather
BOT_USERNAME=YueStBot
ADMIN_USERNAME=yumee_yue
ADMIN_TELEGRAM_ID=id_angka_telegram_anda
PORT=3000`}
              </pre>
              <p className="text-slate-500">
                Anda juga dapat menanam <code className="font-mono">BOT_TOKEN</code> secara permanen langsung lewat{' '}
                <strong>Admin Console → Bahasa, QRIS &amp; Gambar</strong> (terenkripsi di SQLite <code className="font-mono">/app/data</code>) tanpa harus menulisnya di <code className="font-mono">.env</code>. Password Admin Console &amp; enkripsi Clone Bot juga dikelola otomatis di <code className="font-mono">/app/data</code>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
