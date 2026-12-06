import { mainDb } from '../db/database.ts';
import { telegrafManager } from './telegrafManager.ts';

let broadcastTimer: NodeJS.Timeout | null = null;
let subscriptionTimer: NodeJS.Timeout | null = null;

export async function runBroadcastCycle(force = false) {
  const intervalHours = Number(mainDb.getSetting('broadcast_interval_hours', '0'));
  if (!force && (!intervalHours || ![2, 4, 6, 8].includes(intervalHours))) {
    return { executed: false, reason: 'Broadcast interval disabled' };
  }

  const lastStr = mainDb.getSetting('last_broadcast_at', '');
  if (!force && lastStr) {
    const elapsedMs = Date.now() - new Date(lastStr).getTime();
    const requiredMs = intervalHours * 60 * 60 * 1000;
    if (elapsedMs < requiredMs) {
      return { executed: false, reason: 'Interval not reached yet' };
    }
  }

  const products = mainDb.listProducts(undefined, true).filter((p) => p.stock > 0);
  if (products.length === 0) {
    return { executed: false, reason: 'No in-stock active products' };
  }

  // Pick configured product or next product in rotation based on broadcast log count
  const pickedId = mainDb.getSetting('broadcast_product_id', 'auto');
  const logs = mainDb.listBroadcastLogs();
  const product =
    (pickedId !== 'auto' ? products.find((p) => String(p.id) === pickedId) : undefined) ||
    products[logs.length % products.length];
  await telegrafManager.sendBroadcast(mainDb, product);
  return { executed: true, productName: product.name_id };
}

export async function runSubscriptionLifecycle() {
  const { expired, expiringSoon } = mainDb.expireAndGetReminders();
  for (const sub of expiringSoon) {
    await telegrafManager.notifyBuyerAndSync(
      sub.user_telegram_id,
      mainDb.getSetting('vip_image', ''),
      `⏰ Pengingat Langganan VIP (${sub.sub_code})\n\n` +
        `Paket ${sub.plan_name} Anda akan berakhir pada ${sub.expires_at?.slice(0, 10)}.\n` +
        `Tekan tombol di bawah untuk memperpanjang agar layanan tetap aktif!`,
      [[{ text: '🔄 Perpanjang Langganan', callback_data: 'menu:subs' }]]
    );
  }
  for (const sub of expired) {
    await telegrafManager.notifyBuyerAndSync(
      sub.user_telegram_id,
      mainDb.getSetting('vip_image', ''),
      `⌛ Masa langganan VIP ${sub.sub_code} (${sub.plan_name}) telah berakhir.\n` +
        `Perpanjang kapan saja melalui tombol di bawah.`,
      [[{ text: '🔄 Perpanjang Sekarang', callback_data: 'menu:subs' }]]
    );
  }
  return { expiredCount: expired.length, reminderCount: expiringSoon.length };
}

export function startSchedulers() {
  if (broadcastTimer) clearInterval(broadcastTimer);
  if (subscriptionTimer) clearInterval(subscriptionTimer);

  // Check broadcast schedule every 5 minutes
  broadcastTimer = setInterval(() => {
    runBroadcastCycle(false).catch((e) => console.error('[Scheduler] Broadcast error:', e));
  }, 5 * 60 * 1000);

  // Check subscription expiry & reminders every 15 minutes
  subscriptionTimer = setInterval(() => {
    runSubscriptionLifecycle().catch((e) => console.error('[Scheduler] Subscription error:', e));
  }, 15 * 60 * 1000);

  // Run initial lifecycle check once on startup
  runSubscriptionLifecycle().catch(() => {});
}

export function stopSchedulers() {
  if (broadcastTimer) clearInterval(broadcastTimer);
  if (subscriptionTimer) clearInterval(subscriptionTimer);
  broadcastTimer = null;
  subscriptionTimer = null;
}
