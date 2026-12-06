import React, { useEffect, useRef, useState } from 'react';
import {
  ImagePlus,
  RotateCcw,
  Send,
  ShieldAlert,
  UserCheck,
  UserMinus,
  ExternalLink,
  ShoppingBag,
} from 'lucide-react';
import { SafeImage } from './SafeImage.tsx';

export interface InlineButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export interface BotView {
  imageUrl: string;
  caption: string;
  buttons: InlineButton[][];
  toast?: string;
  awaitingInput?: 'clone_token' | 'payment_note' | 'admin_text' | 'photo_or_url' | null;
}

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  imageUrl?: string;
  caption: string;
  buttons?: InlineButton[][];
  timestamp: string;
}

interface PublicOverview {
  botName: string;
  adminUsername: string;
  sellerUsername: string;
  activeClones: Array<{ id: number; clone_code: string; bot_username: string; status: string }>;
  categories: Array<{
    id: number;
    name_id: string;
    name_en: string;
    image_url: string;
  }>;
  products: Array<{
    id: number;
    category_id: number;
    name_id: string;
    name_en: string;
    description_id: string;
    price: number;
    stock: number;
    image_url: string;
  }>;
  plans: Array<{
    id: number;
    name_id: string;
    name_en: string;
    price: number;
    duration_days: number;
  }>;
}

interface BotSimulatorProps {
  overview: PublicOverview | null;
  onRefreshOverview: () => void;
}

export const BotSimulator: React.FC<BotSimulatorProps> = ({ overview, onRefreshOverview }) => {
  const [actorId, setActorId] = useState('77001122');
  const [actorUsername, setActorUsername] = useState('pastel_guest');
  const [actorName, setActorName] = useState('Ayu Lestari');
  const [selectedCloneId, setSelectedCloneId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [awaitingInput, setAwaitingInput] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const showToast = (msg?: string) => {
    if (!msg) return;
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const appendBotView = (view: BotView) => {
    setMessages((prev) => [
      ...prev.slice(-14),
      {
        id: `${Date.now()}-${Math.random()}`,
        sender: 'bot',
        imageUrl: view.imageUrl,
        caption: view.caption,
        buttons: view.buttons,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setAwaitingInput(view.awaitingInput || null);
    showToast(view.toast);
  };

  const startBot = async (
    cloneOverride?: string,
    actorOverride?: { id: string; username: string; name: string }
  ) => {
    setBusy(true);
    try {
      const res = await fetch('/api/bot/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          telegramId: actorOverride?.id ?? actorId,
          username: actorOverride?.username ?? actorUsername,
          fullName: actorOverride?.name ?? actorName,
          cloneId: cloneOverride !== undefined ? cloneOverride : selectedCloneId,
        }),
      });
      const data = await res.json();
      if (data.view) {
        setMessages([]);
        appendBotView(data.view);
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoUploadInChat = (file: File | undefined) => {
    if (!file || busy) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      setBusy(true);
      try {
        const res = await fetch('/api/bot/photo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            telegramId: actorId,
            username: actorUsername,
            fullName: actorName,
            imageUrl: reader.result,
            cloneId: selectedCloneId,
          }),
        });
        const data = await res.json();
        if (data.view) {
          appendBotView(data.view);
          onRefreshOverview();
        }
      } finally {
        setBusy(false);
      }
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    startBot('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Poll delivery inbox so Admin verification instantly pushes delivered digital goods into chat
  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/bot/inbox?userId=${encodeURIComponent(actorId)}`);
        const data = await res.json();
        if (Array.isArray(data.messages) && data.messages.length > 0) {
          for (const m of data.messages) {
            appendBotView({
              imageUrl: m.imageUrl,
              caption: m.caption,
              buttons: m.buttons || [[{ text: '🏠 Menu Utama', callback_data: 'menu:home' }]],
            });
          }
          onRefreshOverview();
        }
      } catch {
        // ignore transient poll errors
      }
    }, 3000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actorId]);

  const handleButtonPress = async (btn: InlineButton) => {
    if (btn.url) {
      showToast(`External link: ${btn.url}`);
      return;
    }
    if (!btn.callback_data || busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/bot/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          telegramId: actorId,
          username: actorUsername,
          fullName: actorName,
          callbackData: btn.callback_data,
          cloneId: selectedCloneId,
        }),
      });
      const data = await res.json();
      if (data.view) {
        appendBotView(data.view);
        onRefreshOverview();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = textInput.trim();
    if (!val || busy) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `${Date.now()}-u`,
        sender: 'user',
        caption: val,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setTextInput('');
    setBusy(true);
    try {
      if (val === '/start' || val === '/menu') {
        await startBot();
        return;
      }
      const res = await fetch('/api/bot/text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          telegramId: actorId,
          username: actorUsername,
          fullName: actorName,
          text: val,
          cloneId: selectedCloneId,
        }),
      });
      const data = await res.json();
      if (data.view) {
        appendBotView(data.view);
        onRefreshOverview();
      }
    } finally {
      setBusy(false);
    }
  };

  const triggerGroupEvent = async (type: 'join' | 'leave') => {
    setBusy(true);
    try {
      const res = await fetch('/api/bot/group-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          chatId: '-1002026001',
          targetUsername: actorUsername,
          targetUserId: actorId,
        }),
      });
      const data = await res.json();
      if (data.view) appendBotView(data.view);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Live Interactive Telegram Bot Viewport */}
        <div className="lg:col-span-6 bg-white border border-[#EDE0E7] rounded-2xl overflow-hidden shadow-xs">
          {/* Bot Header */}
          <div className="px-5 py-3.5 bg-gradient-to-r from-[#FDF1F6] via-[#FFFFFF] to-[#EEF6FD] border-b border-[#EDE0E7] flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 truncate">
                  {selectedCloneId
                    ? `Clone Bot #${selectedCloneId}`
                    : overview?.botName || 'YueStBot / YuStoreBot'}
                </h2>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Inline Keyboard Store · QRIS Checkout · Admin @{overview?.adminUsername || 'yumee_yue'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {overview && overview.activeClones.length > 0 && (
                <select
                  aria-label="Select Bot Instance"
                  value={selectedCloneId}
                  onChange={(e) => {
                    setSelectedCloneId(e.target.value);
                    startBot(e.target.value);
                  }}
                  className="text-xs bg-white border border-[#E5D5DF] rounded-lg px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#E485A7]"
                >
                  <option value="">Main: YueStBot</option>
                  {overview.activeClones.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      Clone: @{c.bot_username}
                    </option>
                  ))}
                </select>
              )}
              <div className="flex items-center rounded-lg border border-[#E5D5DF] bg-white p-0.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    handleButtonPress({ text: 'ID', callback_data: 'lang:set:id' })
                  }
                  className="px-2 py-1 text-[11px] font-semibold rounded-md text-slate-700 hover:bg-[#FDF1F6] hover:text-[#B84D74] transition-colors"
                >
                  ID
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    handleButtonPress({ text: 'EN', callback_data: 'lang:set:en' })
                  }
                  className="px-2 py-1 text-[11px] font-semibold rounded-md text-slate-700 hover:bg-[#EEF6FD] hover:text-[#376391] transition-colors"
                >
                  EN
                </button>
              </div>
              <button
                type="button"
                onClick={() => startBot()}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#FDF1F6] text-[#B84D74] border border-[#F3D5E1] hover:bg-[#FAE4ED] transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>/start</span>
              </button>
            </div>
          </div>

          {/* Toast feedback */}
          {toast && (
            <div className="px-4 py-2 bg-[#EEF6FD] border-b border-[#D7E8F8] text-xs font-medium text-[#376391]">
              {toast}
            </div>
          )}

          {/* Chat Canvas */}
          <div className="h-[520px] overflow-y-auto p-4 space-y-4 bg-gradient-to-b from-[#FDF8FA] to-[#F4F8FC]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.sender === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl overflow-hidden border ${
                    msg.sender === 'user'
                      ? 'bg-[#EAF3FC] border-[#D3E5F7] text-slate-900 px-4 py-2.5'
                      : 'bg-white border-[#EDE0E7] text-slate-800 shadow-2xs'
                  }`}
                >
                  {msg.sender === 'bot' && msg.imageUrl && (
                    <div className="bg-[#FAF4F7] border-b border-[#F2E6EC]">
                      <SafeImage
                        src={msg.imageUrl}
                        alt="Bot page visual"
                        className={`w-full object-cover ${
                          msg.imageUrl.startsWith('data:image/png')
                            ? 'max-h-60 object-contain p-3 bg-white'
                            : 'h-44'
                        }`}
                      />
                    </div>
                  )}
                  <div className={msg.sender === 'bot' ? 'p-3.5 space-y-2' : 'space-y-1'}>
                    <p className="text-[13px] leading-relaxed whitespace-pre-line break-words">
                      {msg.caption}
                    </p>
                    <p className="text-[10px] text-slate-400 text-right tabular-nums">
                      {msg.timestamp}
                    </p>
                  </div>
                </div>

                {/* Inline Keyboard */}
                {msg.sender === 'bot' && msg.buttons && msg.buttons.length > 0 && (
                  <div className="w-[90%] mt-1.5 space-y-1.5">
                    {msg.buttons.map((row, rIdx) => (
                      <div key={rIdx} className="flex gap-1.5">
                        {row.map((btn, bIdx) => (
                          <button
                            key={bIdx}
                            type="button"
                            disabled={busy}
                            onClick={() => handleButtonPress(btn)}
                            className="flex-1 min-h-[38px] px-3 py-2 text-xs font-medium rounded-xl bg-white/95 hover:bg-[#FDF1F6] active:scale-[0.99] text-slate-800 border border-[#E6D7E0] hover:border-[#E485A7] transition-all flex items-center justify-center gap-1.5 truncate shadow-2xs"
                          >
                            <span className="truncate">{btn.text}</span>
                            {btn.url && <ExternalLink className="w-3 h-3 shrink-0 text-[#5A8DC2]" />}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {/* Text / Photo Input */}
          <form
            onSubmit={handleSendText}
            className="p-3 bg-white border-t border-[#EDE0E7] flex items-center gap-2"
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={
                awaitingInput === 'clone_token'
                  ? 'Tempel token @BotFather (123456:ABC...)'
                  : awaitingInput === 'photo_or_url'
                    ? 'Tempel URL gambar/GIF atau klik Kirim Foto/GIF di kanan...'
                    : awaitingInput === 'admin_text'
                      ? 'Ketik nilai baru lalu tekan Send...'
                      : 'Navigasi pakai tombol · atau ketik /start /admin'
              }
              className="flex-1 text-xs px-3.5 py-2.5 rounded-xl border border-[#E5D5DF] bg-[#FDF9FB] text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#E485A7]"
            />
            {awaitingInput === 'photo_or_url' && (
              <label className="h-9 px-3 rounded-xl bg-[#EEF6FD] hover:bg-[#DCEBFA] text-[#376391] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Foto / GIF</span>
                <input
                  type="file"
                  accept="image/*,image/gif,.gif,video/mp4"
                  className="hidden"
                  onChange={(e) => handlePhotoUploadInChat(e.target.files?.[0])}
                />
              </label>
            )}
            <button
              type="submit"
              disabled={busy || !textInput.trim()}
              aria-label="Send message"
              className="h-9 px-3.5 rounded-xl bg-[#C95D84] hover:bg-[#B84D74] disabled:opacity-40 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </form>

          {/* Group Moderation & Buyer/Admin Persona Simulator Bar */}
          <div className="px-4 py-3 bg-[#F9F4F7] border-t border-[#EDE0E7] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <div className="flex items-center rounded-lg border border-[#E5D5DF] bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setActorId('77001122');
                    setActorUsername('pastel_guest');
                    setActorName('Ayu Lestari');
                    startBot(undefined, {
                      id: '77001122',
                      username: 'pastel_guest',
                      name: 'Ayu Lestari',
                    });
                  }}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                    actorUsername !== (overview?.adminUsername || 'yumee_yue')
                      ? 'bg-[#EEF6FD] text-[#376391]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pembeli
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const adm = overview?.adminUsername || 'yumee_yue';
                    setActorId('99000111');
                    setActorUsername(adm);
                    setActorName('Yumee Admin');
                    startBot(undefined, {
                      id: '99000111',
                      username: adm,
                      name: 'Yumee Admin',
                    });
                  }}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                    actorUsername === (overview?.adminUsername || 'yumee_yue')
                      ? 'bg-[#FDF1F6] text-[#B84D74]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Admin (@{overview?.adminUsername || 'yumee_yue'})
                </button>
              </div>
              <input
                type="text"
                value={actorUsername}
                onChange={(e) => setActorUsername(e.target.value.replace(/^@/, ''))}
                aria-label="Test Telegram Username"
                className="w-24 px-2 py-1 rounded-md border border-[#E5D5DF] bg-white text-xs font-mono text-slate-800"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => triggerGroupEvent('join')}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#EAF3FC] text-[#376391] hover:bg-[#DCEBFA] inline-flex items-center gap-1 transition-colors"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Group Join</span>
              </button>
              <button
                type="button"
                onClick={() => triggerGroupEvent('leave')}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#FDF1F6] text-[#B84D74] hover:bg-[#FAE4ED] inline-flex items-center gap-1 transition-colors"
              >
                <UserMinus className="w-3.5 h-3.5" />
                <span>Group Leave</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  handleButtonPress({
                    text: 'Group Mod',
                    callback_data: `group:panel:-1002026001:${actorId}:${actorUsername}`,
                  })
                }
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#E5D5DF] text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 transition-colors"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-[#C95D84]" />
                <span>Warn / Kick</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Storefront Catalog & Quick Inspection */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white border border-[#EDE0E7] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#5A8DC2]">Pastel Digital Storefront</p>
                <h1 className="text-xl font-bold text-slate-900 tracking-tight text-balance">
                  YueStBot · YuStoreBot Live Store
                </h1>
              </div>
              <button
                type="button"
                onClick={() => handleButtonPress({ text: 'Shop', callback_data: 'menu:shop' })}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#C95D84] hover:bg-[#B84D74] text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Open Catalog in Bot</span>
              </button>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              Every customer page, product category, QRIS invoice, VIP subscription, and group moderation control runs through inline buttons with dedicated visual headers and instant SQLite persistence.
            </p>

            {/* Quick Product Preview Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              {(overview?.products || []).slice(0, 4).map((prod) => (
                <div
                  key={prod.id}
                  className="border border-[#EDE0E7] rounded-xl overflow-hidden bg-[#FDFBFC] flex flex-col"
                >
                  <SafeImage
                    src={prod.image_url}
                    alt={prod.name_id}
                    className="w-full h-32 object-cover"
                  />
                  <div className="p-3.5 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 line-clamp-1">
                        {prod.name_id}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                        <span className="font-mono font-medium text-[#B84D74]">
                          Rp {Math.round(prod.price).toLocaleString('id-ID')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Stock {prod.stock}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleButtonPress({
                          text: prod.name_id,
                          callback_data: `shop:prod:${prod.id}`,
                        })
                      }
                      className="w-full py-2 px-3 text-xs font-medium rounded-lg bg-[#EEF6FD] hover:bg-[#DCEBFA] text-[#376391] transition-colors"
                    >
                      View &amp; Buy via QRIS
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Subscription VIP Tiers Summary */}
          <div className="bg-white border border-[#EDE0E7] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">VIP Bot Subscriptions</h3>
                <p className="text-xs text-slate-500">
                  QRIS activation · @{overview?.adminUsername || 'yumee_yue'} verification · Auto expiry reminders
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleButtonPress({ text: 'VIP', callback_data: 'menu:subs' })}
                className="text-xs font-semibold text-[#B84D74] hover:underline whitespace-nowrap shrink-0"
              >
                Open Plans in Bot
              </button>
            </div>

            <div className="divide-y divide-[#F2E6EC]">
              {(overview?.plans || []).map((plan) => (
                <div
                  key={plan.id}
                  className="py-3 flex items-center justify-between gap-4 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{plan.name_id}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      Duration: {plan.duration_days} days · Status tracking: Pending / Active / Expired
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleButtonPress({
                        text: plan.name_id,
                        callback_data: `subs:buy:${plan.id}`,
                      })
                    }
                    className="px-3 py-1.5 text-xs font-mono font-medium rounded-lg bg-[#FDF1F6] hover:bg-[#FAE4ED] text-[#B84D74] tabular-nums whitespace-nowrap shrink-0 transition-colors"
                  >
                    Rp {Math.round(plan.price).toLocaleString('id-ID')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
