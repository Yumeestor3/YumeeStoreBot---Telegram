import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { BotActor, BotEngine, BotNotification } from './src/bot/engine.ts';
import { I18N, Lang } from './src/bot/i18n.ts';
import { runBroadcastCycle, startSchedulers, stopSchedulers } from './src/bot/scheduler.ts';
import { telegrafManager } from './src/bot/telegrafManager.ts';
import { DEFAULT_IMAGES, getCloneDb, mainDb, StoreDatabase } from './src/db/database.ts';
import {
  encryptBotToken,
  hashPassword,
  maskBotToken,
  signAdminSessionToken,
  verifyAdminSessionToken,
  verifyPassword,
} from './src/utils/crypto.ts';

const PORT = Number(process.env.PORT || 3000);

// In-memory delivery inbox for the interactive web bot preview so admin verifications
// deliver real product & thank-you photo messages instantly to the simulated buyer chat.
const previewInbox = new Map<string, BotNotification[]>();

function pushPreviewInbox(userTelegramId: string, note: BotNotification) {
  const list = previewInbox.get(userTelegramId) || [];
  list.push(note);
  previewInbox.set(userTelegramId, list.slice(-20));
}

function getTargetDb(cloneIdParam?: string | number): { db: StoreDatabase; isClone: boolean } {
  const cloneId = Number(cloneIdParam);
  if (cloneId && !Number.isNaN(cloneId)) {
    const clone = mainDb.getClone(cloneId);
    if (clone && clone.status === 'Active') {
      return { db: getCloneDb(clone.db_path), isClone: true };
    }
  }
  return { db: mainDb, isClone: false };
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin authentication required' });
    return;
  }
  const token = auth.slice('Bearer '.length).trim();
  const verified = verifyAdminSessionToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Invalid or expired admin session' });
    return;
  }
  (req as any).adminUser = verified;
  next();
}

function sanitizeImageUrl(url: string | undefined, fallback: string): string {
  if (!url) return fallback;
  const trimmed = url.trim();
  if (
    trimmed.startsWith('/src/assets/images/') ||
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    /^data:(image\/(png|jpeg|jpg|webp|gif)|video\/mp4);base64,/i.test(trimmed)
  ) {
    return trimmed;
  }
  return fallback;
}

function saveDataUrlToUploads(dataUrl: string, prefix = 'up'): string | null {
  const match = dataUrl.match(/^data:(image\/(png|jpeg|jpg|webp|gif)|video\/mp4);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const base64Data = match[3];
  const buffer = Buffer.from(base64Data, 'base64');
  if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
    return null;
  }
  const extMap: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
  };
  const ext = extMap[mime] || 'bin';
  const uploadDir = path.resolve(process.cwd(), 'data', 'uploads');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  const filename = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const dest = path.resolve(uploadDir, filename);
  if (!dest.startsWith(uploadDir + path.sep)) return null;
  fs.writeFileSync(dest, buffer);
  return `/uploads/${filename}`;
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  const uploadsDir = path.resolve(process.cwd(), 'data', 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.use('/uploads', express.static(uploadsDir));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      bot: telegrafManager.getStatus(),
    });
  });

  // Safe source-code archive export (strictly static file allowlist, never includes .env or data/)
  app.get('/api/export-source', (_req, res) => {
    const candidates = [
      'package.json',
      'tsconfig.json',
      'vite.config.ts',
      'index.html',
      'metadata.json',
      'server.ts',
      'Dockerfile',
      'README.md',
      '.env.example',
      '.gitignore',
      'src',
    ];
    const existing = candidates.filter((item) =>
      fs.existsSync(path.resolve(process.cwd(), item))
    );
    execFile(
      'tar',
      ['-czf', '-', ...existing],
      { cwd: process.cwd(), encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 },
      (err, stdout) => {
        if (err) {
          res.status(500).json({ error: 'Failed to create source archive' });
          return;
        }
        res.setHeader('Content-Type', 'application/gzip');
        res.setHeader('Content-Disposition', 'attachment; filename="yuestbot-source.tar.gz"');
        res.send(stdout);
      }
    );
  });

  // Public overview (no secrets, no customer PII, no tokens)
  app.get('/api/public/overview', (_req, res) => {
    const settings = mainDb.getAllSettings();
    const activeClones = mainDb
      .listClones()
      .filter((c) => c.status === 'Active')
      .map((c) => ({
        id: c.id,
        clone_code: c.clone_code,
        bot_username: c.bot_username,
        status: c.status,
      }));

    res.json({
      botName: settings.bot_name || 'YueStBot / YuStoreBot',
      adminUsername: settings.admin_username || 'yumee_yue',
      sellerUsername: settings.seller_username || 'yumee_yue',
      defaultLanguage: settings.default_language || 'id',
      runtime: telegrafManager.getStatus(),
      activeClones,
      categories: mainDb.listCategories(true),
      products: mainDb.listProducts(undefined, true).map((p) => ({
        id: p.id,
        category_id: p.category_id,
        name_id: p.name_id,
        name_en: p.name_en,
        description_id: p.description_id,
        description_en: p.description_en,
        price: p.price,
        stock: p.stock,
        image_url: p.image_url,
      })),
      plans: mainDb.listSubscriptionPlans(true),
      groups: mainDb.listGroups(),
    });
  });

  // =========================================================================
  // INTERACTIVE BOT ENGINE API (shares exact SQLite + BotEngine with Telegraf)
  // =========================================================================
  app.post('/api/bot/start', async (req, res) => {
    try {
      const { telegramId, username, fullName, cloneId } = req.body || {};
      const actor: BotActor = {
        telegramId: String(telegramId || '77001122'),
        username: String(username || 'pastel_guest').replace(/^@/, ''),
        fullName: String(fullName || 'Ayu Lestari'),
      };
      const { db, isClone } = getTargetDb(cloneId);
      const engine = new BotEngine(db, isClone);
      const view = await engine.renderMainMenu(actor);
      res.json({ view });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to render bot menu' });
    }
  });

  app.post('/api/bot/callback', async (req, res) => {
    try {
      const { telegramId, username, fullName, callbackData, cloneId } = req.body || {};
      const actor: BotActor = {
        telegramId: String(telegramId || '77001122'),
        username: String(username || 'pastel_guest').replace(/^@/, ''),
        fullName: String(fullName || 'Ayu Lestari'),
      };
      const cb = String(callbackData || 'menu:home');
      const { db, isClone } = getTargetDb(cloneId);
      const engine = new BotEngine(db, isClone);

      const adminHandle = db.getSetting('admin_username', 'yumee_yue').toLowerCase();
      const isActorAdmin = actor.username.toLowerCase() === adminHandle;

      if (isActorAdmin && cb === 'admin:bcast_now') {
        await runBroadcastCycle(true);
        const view = await engine.handleCallback(actor, 'admin:broadcast');
        view.toast = 'Siaran produk berhasil dikirim!';
        res.json({ view });
        return;
      }

      if (isActorAdmin && !isClone && cb.startsWith('admin:verify_clone:')) {
        const targetCloneId = Number(cb.split(':')[2]);
        const clone = mainDb.updateCloneStatus(targetCloneId, 'Active');
        if (clone) {
          await telegrafManager.startCloneBot(clone);
        }
        const view = await engine.handleCallback(actor, 'admin:clones');
        view.toast = 'Clone Bot disetujui & aktif!';
        res.json({ view });
        return;
      }

      if (isActorAdmin && !isClone && cb.startsWith('admin:disable_clone:')) {
        const targetCloneId = Number(cb.split(':')[2]);
        telegrafManager.stopCloneBot(targetCloneId);
      }

      const view = await engine.handleCallback(actor, cb);

      // Forward any real Telegram notifications if main bot is online
      if (view.notifications) {
        for (const n of view.notifications) {
          if (n.target === 'user' && n.telegramId) {
            pushPreviewInbox(n.telegramId, n);
            await telegrafManager.notifyBuyerAndSync(n.telegramId, n.imageUrl, n.caption, n.buttons);
          }
        }
      }

      res.json({ view });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Callback failed' });
    }
  });

  app.post('/api/bot/text', async (req, res) => {
    try {
      const { telegramId, username, fullName, text, cloneId } = req.body || {};
      const actor: BotActor = {
        telegramId: String(telegramId || '77001122'),
        username: String(username || 'pastel_guest').replace(/^@/, ''),
        fullName: String(fullName || 'Ayu Lestari'),
      };
      const { db, isClone } = getTargetDb(cloneId);
      const engine = new BotEngine(db, isClone);
      if (String(text || '').trim() === '/admin') {
        const view = await engine.renderAdminMenu(actor);
        res.json({ view });
        return;
      }
      if (String(text || '').trim() === '/help') {
        const view = await engine.handleCallback(actor, 'menu:help');
        res.json({ view });
        return;
      }
      const view = await engine.handleTextInput(actor, String(text || ''), (tok) =>
        telegrafManager.verifyTelegramToken(tok)
      );
      if (!view) {
        const fallback = await engine.renderMainMenu(actor);
        res.json({ view: fallback });
        return;
      }
      res.json({ view });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Text input failed' });
    }
  });

  app.post('/api/bot/photo', async (req, res) => {
    try {
      const { telegramId, username, fullName, imageUrl, cloneId } = req.body || {};
      const actor: BotActor = {
        telegramId: String(telegramId || '77001122'),
        username: String(username || 'pastel_guest').replace(/^@/, ''),
        fullName: String(fullName || 'Ayu Lestari'),
      };
      const { db, isClone } = getTargetDb(cloneId);
      const engine = new BotEngine(db, isClone);
      const rawImg = String(imageUrl || '');
      const persisted = rawImg.startsWith('data:') ? saveDataUrlToUploads(rawImg, 'sim') : null;
      const safeImg = persisted || sanitizeImageUrl(rawImg, DEFAULT_IMAGES.welcome);
      const view = await engine.handlePhotoInput(actor, safeImg);
      if (!view) {
        res.json({ view: await engine.renderMainMenu(actor) });
        return;
      }
      res.json({ view });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Photo input failed' });
    }
  });

  app.post('/api/bot/group-event', async (req, res) => {
    try {
      const { type, chatId, targetUsername, targetUserId } = req.body || {};
      const cid = String(chatId || '-1002026001');
      const group = mainDb.getGroup(cid) || mainDb.upsertGroup(cid, 'YueStBot Community Lounge');
      const uname = String(targetUsername || 'new_member').replace(/^@/, '');
      const uid = String(targetUserId || '88990011');
      const lang: Lang = mainDb.getSetting('default_language', 'id') === 'en' ? 'en' : 'id';
      const t = I18N[lang];

      if (type === 'join') {
        const tpl = mainDb.getSetting(
          lang === 'id' ? 'group_welcome_caption_id' : 'group_welcome_caption_en',
          t.groupWelcomeDefault
        );
        res.json({
          view: {
            imageUrl: mainDb.getSetting('group_welcome_image', DEFAULT_IMAGES.groupWelcome),
            caption: tpl.replace('{user}', `@${uname}`).replace('{group}', group.title),
            buttons: [
              [
                { text: t.btnShop, callback_data: 'menu:shop' },
                { text: t.groupModTitle, callback_data: `group:panel:${cid}:${uid}:${uname}` },
              ],
            ],
          },
        });
        return;
      }

      const tpl = mainDb.getSetting(
        lang === 'id' ? 'group_goodbye_caption_id' : 'group_goodbye_caption_en',
        t.groupGoodbyeDefault
      );
      res.json({
        view: {
          imageUrl: mainDb.getSetting('group_goodbye_image', DEFAULT_IMAGES.groupGoodbye),
          caption: tpl.replace('{user}', `@${uname}`).replace('{group}', group.title),
          buttons: [[{ text: t.btnBackMenu, callback_data: 'menu:home' }]],
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Group event failed' });
    }
  });

  app.get('/api/bot/inbox', (req, res) => {
    const userId = String(req.query.userId || '77001122');
    const items = previewInbox.get(userId) || [];
    previewInbox.set(userId, []);
    res.json({ messages: items });
  });

  // =========================================================================
  // ADMIN AUTHENTICATION (Server-side scrypt + HMAC Bearer Session)
  // =========================================================================
  app.get('/api/admin/auth/status', (_req, res) => {
    const envPass = (process.env.ADMIN_PASSCODE || '').trim();
    const storedHash = mainDb.getSetting('admin_password_hash', '');
    res.json({
      envConfigured: envPass.length > 0,
      claimed: envPass.length > 0 || storedHash.length > 0,
      adminUsername: mainDb.getSetting('admin_username', 'yumee_yue'),
    });
  });

  app.post('/api/admin/auth/claim', (req, res) => {
    const envPass = (process.env.ADMIN_PASSCODE || '').trim();
    const storedHash = mainDb.getSetting('admin_password_hash', '');
    if (envPass.length > 0 || storedHash.length > 0) {
      res.status(409).json({ error: 'Admin password already claimed. Please sign in.' });
      return;
    }
    const password = String(req.body?.password || '');
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    mainDb.setSetting('admin_password_hash', hashPassword(password));
    const adminUser = mainDb.getSetting('admin_username', 'yumee_yue');
    const token = signAdminSessionToken(adminUser);
    res.json({ token, adminUsername: adminUser });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const password = String(req.body?.password || '');
    const envPass = (process.env.ADMIN_PASSCODE || '').trim();
    const storedHash = mainDb.getSetting('admin_password_hash', '');

    let valid = false;
    if (envPass.length > 0) {
      valid = password === envPass;
    } else if (storedHash.length > 0) {
      valid = verifyPassword(password, storedHash);
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid admin password.' });
      return;
    }
    const adminUser = mainDb.getSetting('admin_username', 'yumee_yue');
    const token = signAdminSessionToken(adminUser);
    res.json({ token, adminUsername: adminUser });
  });

  app.post('/api/admin/auth/change-password', requireAdmin, (req, res) => {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
      return;
    }
    const storedHash = mainDb.getSetting('admin_password_hash', '');
    if (storedHash && !verifyPassword(currentPassword, storedHash)) {
      res.status(401).json({ error: 'Password saat ini tidak cocok.' });
      return;
    }
    mainDb.setSetting('admin_password_hash', hashPassword(newPassword));
    res.json({ ok: true });
  });

  // =========================================================================
  // ADMIN PROTECTED ROUTES (@yumee_yue Dashboard)
  // =========================================================================
  app.get('/api/admin/dashboard', requireAdmin, (req, res) => {
    const { db } = getTargetDb(req.query.cloneId as string | undefined);
    const settings = db.getAllSettings();
    delete settings.admin_password_hash;
    delete settings.main_bot_token_encrypted;

    const clones = mainDb.listClones().map((c) => ({
      id: c.id,
      clone_code: c.clone_code,
      owner_telegram_id: c.owner_telegram_id,
      owner_username: c.owner_username,
      bot_username: c.bot_username,
      token_masked: c.token_masked,
      price: c.price,
      status: c.status,
      db_path: c.db_path,
      created_at: c.created_at,
      approved_at: c.approved_at,
    }));

    res.json({
      settings,
      report: db.getTransactionReport(),
      categories: db.listCategories(false),
      products: db.listProducts(undefined, false),
      orders: db.listOrders(),
      plans: db.listSubscriptionPlans(false),
      subscriptions: db.listSubscriptions(),
      clones,
      customers: db.listUsers(),
      groups: db.listGroups(),
      groupWarns: db.listGroupWarns(),
      broadcastLogs: db.listBroadcastLogs(),
      runtime: telegrafManager.getStatus(),
      envBotTokenConfigured: Boolean((process.env.BOT_TOKEN || '').trim()),
    });
  });

  // Permanent Main Bot Token Management (stored encrypted in SQLite)
  app.post('/api/admin/bot-token', requireAdmin, async (req, res) => {
    const token = String(req.body?.token || '').trim();
    const tokenRegex = /^\d{6,15}:[A-Za-z0-9_-]{30,60}$/;
    if (!tokenRegex.test(token)) {
      res.status(400).json({
        error: 'Format token @BotFather tidak valid (contoh: 123456789:ABCdef...).',
      });
      return;
    }
    const verifiedUsername = await telegrafManager.verifyTelegramToken(token);
    if (!verifiedUsername) {
      res.status(400).json({
        error: 'Token ditolak oleh Telegram API. Periksa kembali token dari @BotFather.',
      });
      return;
    }

    mainDb.setSetting('main_bot_token_encrypted', encryptBotToken(token));
    mainDb.setSetting('main_bot_token_masked', maskBotToken(token));
    const started = await telegrafManager.startMainBot(token);
    res.json({
      ok: started,
      botUsername: verifiedUsername,
      tokenMasked: maskBotToken(token),
      runtime: telegrafManager.getStatus(),
    });
  });

  app.delete('/api/admin/bot-token', requireAdmin, async (_req, res) => {
    mainDb.setSetting('main_bot_token_encrypted', '');
    mainDb.setSetting('main_bot_token_masked', '');
    if ((process.env.BOT_TOKEN || '').trim()) {
      await telegrafManager.startMainBot();
    } else {
      telegrafManager.stopMainBot();
    }
    res.json({ ok: true, runtime: telegrafManager.getStatus() });
  });

  // Categories CRUD
  app.post('/api/admin/categories', requireAdmin, (req, res) => {
    const { db } = getTargetDb(req.query.cloneId as string | undefined);
    const b = req.body || {};
    if (!b.name_id && !b.name_en) {
      res.status(400).json({ error: 'Category name is required' });
      return;
    }
    const cat = db.createCategory({
      name_id: String(b.name_id || b.name_en),
      name_en: String(b.name_en || b.name_id),
      description_id: String(b.description_id || ''),
      description_en: String(b.description_en || ''),
      image_url: sanitizeImageUrl(b.image_url, DEFAULT_IMAGES.shop),
      sort_order: Number(b.sort_order || 0),
      is_active: b.is_active === 0 ? 0 : 1,
    });
    res.json({ category: cat });
  });

  app.delete('/api/admin/categories/:id', requireAdmin, (req, res) => {
    const { db } = getTargetDb(req.query.cloneId as string | undefined);
    db.deleteCategory(Number(req.params.id));
    res.json({ ok: true });
  });

  // Products CRUD
  app.post('/api/admin/products', requireAdmin, (req, res) => {
    const { db } = getTargetDb(req.query.cloneId as string | undefined);
    const b = req.body || {};
    const price = Number(b.price);
    const stock = Number(b.stock ?? 0);
    if (!b.name_id || Number.isNaN(price) || price < 0) {
      res.status(400).json({ error: 'Valid product name and price required' });
      return;
    }
    const product = db.createProduct({
      category_id: Number(b.category_id || 1),
      name_id: String(b.name_id),
      name_en: String(b.name_en || b.name_id),
      description_id: String(b.description_id || ''),
      description_en: String(b.description_en || b.description_id || ''),
      price,
      stock: Math.max(0, stock),
      image_url: sanitizeImageUrl(b.image_url, DEFAULT_IMAGES.shop),
      delivery_items: String(b.delivery_items || ''),
      is_active: b.is_active === 0 ? 0 : 1,
    });
    res.json({ product });
  });

  app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
    const { db } = getTargetDb(req.query.cloneId as string | undefined);
    const id = Number(req.params.id);
    const b = req.body || {};
    const updated = db.updateProduct(id, {
      category_id: b.category_id !== undefined ? Number(b.category_id) : undefined,
      name_id: b.name_id !== undefined ? String(b.name_id) : undefined,
      name_en: b.name_en !== undefined ? String(b.name_en) : undefined,
      description_id: b.description_id !== undefined ? String(b.description_id) : undefined,
      description_en: b.description_en !== undefined ? String(b.description_en) : undefined,
      price: b.price !== undefined ? Number(b.price) : undefined,
      stock: b.stock !== undefined ? Math.max(0, Number(b.stock)) : undefined,
      image_url: b.image_url ? sanitizeImageUrl(b.image_url, DEFAULT_IMAGES.shop) : undefined,
      delivery_items: b.delivery_items !== undefined ? String(b.delivery_items) : undefined,
      is_active: b.is_active !== undefined ? Number(b.is_active) : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    res.json({ product: updated });
  });

  app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
    const { db } = getTargetDb(req.query.cloneId as string | undefined);
    db.deleteProduct(Number(req.params.id));
    res.json({ ok: true });
  });

  // Order Verification & Auto Product Delivery
  app.post('/api/admin/orders/:id/verify', requireAdmin, async (req, res) => {
    const { db } = getTargetDb(req.query.cloneId as string | undefined);
    const orderId = Number(req.params.id);
    const customDelivery = req.body?.deliveryPayload ? String(req.body.deliveryPayload) : undefined;
    const result = db.verifyAndCompleteOrder(orderId, customDelivery);
    if (!result) {
      res.status(404).json({ error: 'Order not found or already completed' });
      return;
    }

    const { order, deliveryText } = result;
    const buyer = db.getUser(order.user_telegram_id);
    const lang: Lang = buyer?.language === 'en' ? 'en' : 'id';
    const t = I18N[lang];
    const deliveryImage = db.getSetting('orders_image', DEFAULT_IMAGES.orders);
    const deliveryCaption =
      `${t.orderDeliveredTitle}\n\n` +
      `🧾 ${order.order_code}\n` +
      `🛍️ ${order.product_name}\n\n` +
      `🔑 Produk Digital Anda:\n${deliveryText}\n\n` +
      `${t.orderThankYou}`;

    const buttons = [[{ text: t.btnOrders, callback_data: 'menu:orders' }]];
    pushPreviewInbox(order.user_telegram_id, {
      target: 'user',
      telegramId: order.user_telegram_id,
      imageUrl: deliveryImage,
      caption: deliveryCaption,
      buttons,
    });
    await telegrafManager.notifyBuyerAndSync(order.user_telegram_id, deliveryImage, deliveryCaption, buttons);

    res.json({ order, deliveryText });
  });

  app.post('/api/admin/orders/:id/reject', requireAdmin, async (req, res) => {
    const { db } = getTargetDb(req.query.cloneId as string | undefined);
    const orderId = Number(req.params.id);
    const reason = String(req.body?.reason || 'Pembayaran QRIS tidak ditemukan');
    const order = db.rejectOrder(orderId, reason);
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    const msg = `❌ Pesanan ${order.order_code} ditolak: ${reason}. Hubungi @${db.getSetting('admin_username', 'yumee_yue')}.`;
    pushPreviewInbox(order.user_telegram_id, {
      target: 'user',
      telegramId: order.user_telegram_id,
      imageUrl: db.getSetting('contact_image', DEFAULT_IMAGES.contact),
      caption: msg,
    });
    await telegrafManager.notifyBuyerAndSync(
      order.user_telegram_id,
      db.getSetting('contact_image', DEFAULT_IMAGES.contact),
      msg
    );
    res.json({ order });
  });

  // Subscription Plans & Approvals
  app.post('/api/admin/plans', requireAdmin, (req, res) => {
    const { db } = getTargetDb(req.query.cloneId as string | undefined);
    const b = req.body || {};
    const plan = db.createSubscriptionPlan({
      name_id: String(b.name_id || 'Paket VIP'),
      name_en: String(b.name_en || b.name_id || 'VIP Plan'),
      description_id: String(b.description_id || ''),
      description_en: String(b.description_en || b.description_id || ''),
      price: Number(b.price || 35000),
      duration_days: Math.max(1, Number(b.duration_days || 30)),
      image_url: sanitizeImageUrl(b.image_url, DEFAULT_IMAGES.vip),
      is_active: 1,
    });
    res.json({ plan });
  });

  app.put('/api/admin/plans/:id', requireAdmin, (req, res) => {
    const { db } = getTargetDb(req.query.cloneId as string | undefined);
    const b = req.body || {};
    const plan = db.updateSubscriptionPlan(Number(req.params.id), {
      name_id: b.name_id !== undefined ? String(b.name_id) : undefined,
      name_en: b.name_en !== undefined ? String(b.name_en) : undefined,
      price: b.price !== undefined ? Number(b.price) : undefined,
      duration_days: b.duration_days !== undefined ? Number(b.duration_days) : undefined,
      is_active: b.is_active !== undefined ? Number(b.is_active) : undefined,
    });
    res.json({ plan });
  });

  app.post('/api/admin/subscriptions/:id/activate', requireAdmin, async (req, res) => {
    const { db } = getTargetDb(req.query.cloneId as string | undefined);
    const sub = db.activateSubscription(Number(req.params.id));
    if (!sub) {
      res.status(404).json({ error: 'Subscription not found' });
      return;
    }
    const msg = `🎉 Langganan VIP ${sub.plan_name} (${sub.sub_code}) AKTIF hingga ${sub.expires_at?.slice(0, 10)}!`;
    pushPreviewInbox(sub.user_telegram_id, {
      target: 'user',
      telegramId: sub.user_telegram_id,
      imageUrl: db.getSetting('vip_image', DEFAULT_IMAGES.vip),
      caption: msg,
    });
    await telegrafManager.notifyBuyerAndSync(
      sub.user_telegram_id,
      db.getSetting('vip_image', DEFAULT_IMAGES.vip),
      msg
    );
    res.json({ subscription: sub });
  });

  app.post('/api/admin/subscriptions/:id/reject', requireAdmin, (req, res) => {
    const { db } = getTargetDb(req.query.cloneId as string | undefined);
    const sub = db.rejectSubscription(Number(req.params.id));
    if (!sub) {
      res.status(404).json({ error: 'Subscription not found' });
      return;
    }
    res.json({ subscription: sub });
  });

  // Clone Bot VIP Management (Main DB only)
  app.post('/api/admin/clones/:id/status', requireAdmin, async (req, res) => {
    const cloneId = Number(req.params.id);
    const status = String(req.body?.status || '') as 'Active' | 'Disabled' | 'Rejected';
    if (!['Active', 'Disabled', 'Rejected'].includes(status)) {
      res.status(400).json({ error: 'Invalid clone status' });
      return;
    }
    const clone = mainDb.updateCloneStatus(cloneId, status);
    if (!clone) {
      res.status(404).json({ error: 'Clone request not found' });
      return;
    }
    let botStarted = false;
    if (status === 'Active') {
      botStarted = await telegrafManager.startCloneBot(clone);
      pushPreviewInbox(clone.owner_telegram_id, {
        target: 'user',
        telegramId: clone.owner_telegram_id,
        imageUrl: mainDb.getSetting('vip_image', DEFAULT_IMAGES.vip),
        caption: `🤖 Clone Bot ${clone.clone_code} (@${clone.bot_username}) telah DISETUJUI & AKTIF dengan database terisolasi!`,
      });
    } else {
      telegrafManager.stopCloneBot(clone.id);
    }

    res.json({
      clone: {
        id: clone.id,
        clone_code: clone.clone_code,
        owner_username: clone.owner_username,
        bot_username: clone.bot_username,
        token_masked: clone.token_masked,
        status: clone.status,
      },
      botStarted,
    });
  });

  // Customer management
  app.post('/api/admin/customers/:telegramId/ban', requireAdmin, (req, res) => {
    const { db } = getTargetDb(req.query.cloneId as string | undefined);
    db.setUserBan(req.params.telegramId, Boolean(req.body?.banned));
    res.json({ ok: true });
  });

  // Admin Media Upload (supports PNG, JPG, WEBP, GIF, MP4)
  app.post('/api/admin/upload', requireAdmin, (req, res) => {
    const dataUrl = String(req.body?.dataUrl || '');
    const saved = saveDataUrlToUploads(dataUrl, 'adm');
    if (!saved) {
      res.status(400).json({
        error: 'Format media tidak didukung atau melebihi batas 10MB (gunakan JPG, PNG, WEBP, atau GIF).',
      });
      return;
    }
    res.json({ url: saved });
  });

  // Settings (QRIS, Seller username, Broadcast interval, Images, Captions)
  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const { db } = getTargetDb(req.query.cloneId as string | undefined);
    const allowedKeys = [
      'bot_name',
      'admin_username',
      'seller_username',
      'qris_payload',
      'qris_image_url',
      'clone_price',
      'default_language',
      'welcome_image',
      'shop_image',
      'orders_image',
      'profile_image',
      'language_image',
      'vip_image',
      'contact_image',
      'group_welcome_image',
      'group_goodbye_image',
      'welcome_caption_id',
      'welcome_caption_en',
      'group_welcome_caption_id',
      'group_welcome_caption_en',
      'group_goodbye_caption_id',
      'group_goodbye_caption_en',
      'broadcast_interval_hours',
      'broadcast_target_chat_id',
      'broadcast_product_id',
      'broadcast_header_text',
      'broadcast_custom_title',
      'broadcast_custom_description',
      'broadcast_button_text',
      'broadcast_custom_image',
    ];

    const body = req.body || {};
    for (const key of allowedKeys) {
      if (body[key] !== undefined) {
        if (key === 'broadcast_custom_image') {
          const val = String(body[key]).trim();
          db.setSetting(key, val ? sanitizeImageUrl(val, '') : '');
        } else if (key.endsWith('_image') || key === 'qris_image_url') {
          db.setSetting(key, sanitizeImageUrl(String(body[key]), DEFAULT_IMAGES.welcome));
        } else {
          db.setSetting(key, String(body[key]));
        }
      }
    }
    if (body.apply_language_to_all && (body.default_language === 'id' || body.default_language === 'en')) {
      db.db.prepare('UPDATE users SET language = ?').run(body.default_language);
    }
    const settings = db.getAllSettings();
    delete settings.admin_password_hash;
    delete settings.main_bot_token_encrypted;
    res.json({ settings });
  });

  // Manual Broadcast Trigger & Interval test
  app.post('/api/admin/broadcast/send-now', requireAdmin, async (req, res) => {
    const productId = req.body?.productId ? Number(req.body.productId) : null;
    if (productId) {
      const product = mainDb.getProduct(productId);
      if (!product) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      await telegrafManager.sendBroadcast(mainDb, product);
      res.json({ ok: true, productName: product.name_id });
      return;
    }
    const result = await runBroadcastCycle(true);
    res.json({ ok: result.executed, ...result });
  });

  // Group / Channel Target Management for Broadcast & Moderation
  app.post('/api/admin/groups', requireAdmin, (req, res) => {
    const rawChatId = String(req.body?.chatId || '').trim().replace(/\s+/g, '');
    const title = String(req.body?.title || '').trim();
    const type = ['group', 'supergroup', 'channel'].includes(String(req.body?.type || ''))
      ? String(req.body.type)
      : rawChatId.startsWith('@')
        ? 'channel'
        : 'supergroup';
    const setAsTarget = req.body?.setAsTarget !== false;

    const isChannelHandle = /^@[a-zA-Z0-9_]{3,}$/.test(rawChatId);
    const isNumericChatId = /^-?\d{5,}$/.test(rawChatId);
    if (!isChannelHandle && !isNumericChatId) {
      res.status(400).json({
        error: 'Format ID Grup / Channel tidak valid. Gunakan @username_channel atau ID -100...',
      });
      return;
    }

    const group = mainDb.upsertGroup(rawChatId, title || rawChatId, type);
    if (setAsTarget) {
      mainDb.setSetting('broadcast_target_chat_id', group.chat_id);
    }
    const settings = mainDb.getAllSettings();
    delete settings.admin_password_hash;
    delete settings.main_bot_token_encrypted;
    res.json({ group, settings });
  });

  app.delete('/api/admin/groups/:chatId', requireAdmin, (req, res) => {
    const chatId = decodeURIComponent(String(req.params.chatId || ''));
    mainDb.deleteGroup(chatId);
    if (mainDb.getSetting('broadcast_target_chat_id', 'all') === chatId) {
      mainDb.setSetting('broadcast_target_chat_id', 'all');
    }
    res.json({ ok: true });
  });

  // Group Warn / Kick from Admin Console
  app.post('/api/admin/groups/warn', requireAdmin, (req, res) => {
    const { chatId, chatTitle, userTelegramId, userUsername, reason } = req.body || {};
    const result = mainDb.addGroupWarn(
      String(chatId || '-1002026001'),
      String(chatTitle || 'YueStBot Community Lounge'),
      String(userTelegramId || '77001122'),
      String(userUsername || 'pastel_guest'),
      String(reason || 'Moderator warning')
    );
    res.json(result);
  });

  app.post('/api/admin/groups/reset-warn', requireAdmin, (req, res) => {
    const { chatId, userTelegramId } = req.body || {};
    mainDb.resetGroupWarn(String(chatId || '-1002026001'), String(userTelegramId || '77001122'));
    res.json({ ok: true });
  });

  // Vite Dev Middleware or Production Static
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  return app;
}

async function main() {
  const app = await createApp();
  const server = app.listen(PORT, '0.0.0.0', async () => {
    console.log(`[YueStBot] Server listening on http://0.0.0.0:${PORT}`);
    await telegrafManager.startMainBot();
    startSchedulers();
  });

  const shutdown = () => {
    stopSchedulers();
    telegrafManager.stopAll();
    server.close(() => process.exit(0));
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

main();
