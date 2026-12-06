import { DEFAULT_IMAGES, StoreDatabase } from '../db/database.ts';
import { encryptBotToken, maskBotToken } from '../utils/crypto.ts';
import {
  AwaitingInputType,
  handleAdminMediaOrText,
  handleAdminPanelCallback,
  renderAdminPanel,
} from './adminBotHandlers.ts';
import { formatRupiah, I18N, Lang } from './i18n.ts';
import { generateQrisDataUrl } from './qris.ts';

export interface InlineButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export interface BotActor {
  telegramId: string;
  username: string;
  fullName: string;
}

export interface BotNotification {
  target: 'admin' | 'user' | 'group';
  telegramId?: string;
  chatId?: string;
  imageUrl: string;
  caption: string;
  buttons?: InlineButton[][];
}

export interface BotView {
  imageUrl: string;
  caption: string;
  buttons: InlineButton[][];
  toast?: string;
  awaitingInput?: AwaitingInputType;
  notifications?: BotNotification[];
}

export class BotEngine {
  constructor(
    private db: StoreDatabase,
    private isCloneInstance = false
  ) {}

  private getLang(userId: string): Lang {
    const user = this.db.getUser(userId);
    return user?.language === 'en' ? 'en' : 'id';
  }

  private getSellerHandle(): string {
    return this.db.getSetting('seller_username', 'yumee_yue').replace(/^@/, '');
  }

  private getAdminHandle(): string {
    return this.db.getSetting('admin_username', 'yumee_yue').replace(/^@/, '');
  }

  private isAdminActor(actor: BotActor): boolean {
    const adminHandle = this.getAdminHandle().toLowerCase();
    const envAdminId = (process.env.ADMIN_TELEGRAM_ID || '').trim();
    return (
      (actor.username && actor.username.toLowerCase() === adminHandle) ||
      (envAdminId !== '' && actor.telegramId === envAdminId)
    );
  }

  public async renderMainMenu(actor: BotActor, toast?: string): Promise<BotView> {
    const user = this.db.upsertUser(actor.telegramId, actor.username, actor.fullName);
    this.db.setUserSession(actor.telegramId, 'idle', {});
    const lang: Lang = user.language === 'en' ? 'en' : 'id';
    const t = I18N[lang];

    const customCaption = this.db.getSetting(
      lang === 'id' ? 'welcome_caption_id' : 'welcome_caption_en',
      ''
    );
    const botTitle = this.db.getSetting('bot_name', 'YueStBot / YuStoreBot');
    const caption = customCaption
      ? `${botTitle}\n\n${customCaption}\n\n👤 ${actor.fullName} (@${actor.username || 'guest'})`
      : `${t.welcomeTitle}\n\n${t.welcomeBody}\n\n👤 ${actor.fullName} (@${actor.username || 'guest'})`;

    const buttons: InlineButton[][] = [
      [
        { text: t.btnShop, callback_data: 'menu:shop' },
        { text: t.btnOrders, callback_data: 'menu:orders' },
      ],
      [
        { text: t.btnProfile, callback_data: 'menu:profile' },
        { text: t.btnLanguage, callback_data: 'menu:language' },
      ],
      [
        { text: t.btnSubs, callback_data: 'menu:subs' },
        ...(this.isCloneInstance ? [] : [{ text: t.btnClone, callback_data: 'menu:clone' }]),
      ],
      [
        { text: t.btnContact, callback_data: 'menu:contact' },
        { text: t.btnHelp, callback_data: 'menu:help' },
      ],
      ...(this.isAdminActor(actor)
        ? [[{ text: '🛡️ Panel Admin (@yumee_yue)', callback_data: 'admin:panel' }]]
        : []),
    ];

    return {
      imageUrl: this.db.getSetting('welcome_image', DEFAULT_IMAGES.welcome),
      caption,
      buttons,
      toast,
      awaitingInput: null,
    };
  }

  public async renderAdminMenu(actor: BotActor): Promise<BotView> {
    this.db.upsertUser(actor.telegramId, actor.username, actor.fullName);
    if (!this.isAdminActor(actor)) {
      return this.renderMainMenu(actor, 'Akses khusus admin');
    }
    return renderAdminPanel(this.db);
  }

  public async handleCallback(actor: BotActor, data: string): Promise<BotView> {
    const user = this.db.upsertUser(actor.telegramId, actor.username, actor.fullName);
    const lang: Lang = user.language === 'en' ? 'en' : 'id';
    const t = I18N[lang];

    if (user.is_banned) {
      return {
        imageUrl: this.db.getSetting('contact_image', DEFAULT_IMAGES.contact),
        caption:
          lang === 'id'
            ? `🚫 Akun Anda sedang dibatasi. Hubungi @${this.getAdminHandle()} untuk bantuan.`
            : `🚫 Your account is restricted. Contact @${this.getAdminHandle()} for support.`,
        buttons: [[{ text: t.btnContact, url: `https://t.me/${this.getAdminHandle()}` }]],
      };
    }

    if (data === 'menu:home') {
      return this.renderMainMenu(actor);
    }

    // 1. SHOP -> CATEGORIES
    if (data === 'menu:shop') {
      const categories = this.db.listCategories(true);
      const rows: InlineButton[][] = [];
      for (let i = 0; i < categories.length; i += 2) {
        const pair = categories.slice(i, i + 2).map((c) => ({
          text: `🌸 ${lang === 'id' ? c.name_id : c.name_en}`,
          callback_data: `shop:cat:${c.id}`,
        }));
        rows.push(pair);
      }
      rows.push([{ text: t.btnBackMenu, callback_data: 'menu:home' }]);

      return {
        imageUrl: this.db.getSetting('shop_image', DEFAULT_IMAGES.shop),
        caption: `${t.shopTitle}\n\n${t.shopChooseCategory}`,
        buttons: rows,
      };
    }

    // 2. SHOP -> CATEGORY PRODUCTS
    if (data.startsWith('shop:cat:')) {
      const catId = Number(data.split(':')[2]);
      const cat = this.db.getCategory(catId);
      if (!cat) return this.renderMainMenu(actor, 'Category not found');
      const products = this.db.listProducts(catId, true);

      const rows: InlineButton[][] = products.map((p) => [
        {
          text: `${p.stock > 0 ? '🩵' : '▫️'} ${lang === 'id' ? p.name_id : p.name_en} · ${formatRupiah(p.price)}`,
          callback_data: `shop:prod:${p.id}`,
        },
      ]);
      rows.push([
        { text: t.btnBack, callback_data: 'menu:shop' },
        { text: t.btnBackMenu, callback_data: 'menu:home' },
      ]);

      const catTitle = lang === 'id' ? cat.name_id : cat.name_en;
      const catDesc = lang === 'id' ? cat.description_id : cat.description_en;

      return {
        imageUrl: cat.image_url || this.db.getSetting('shop_image', DEFAULT_IMAGES.shop),
        caption:
          products.length > 0
            ? `${t.categoryProductsTitle}: ${catTitle}\n${catDesc}`
            : `${catTitle}\n\n${t.shopEmpty}`,
        buttons: rows,
      };
    }

    // 3. SHOP -> PRODUCT DETAIL
    if (data.startsWith('shop:prod:')) {
      const prodId = Number(data.split(':')[2]);
      const product = this.db.getProduct(prodId);
      if (!product) return this.renderMainMenu(actor, 'Product not found');

      const name = lang === 'id' ? product.name_id : product.name_en;
      const desc = lang === 'id' ? product.description_id : product.description_en;
      const statusText = product.stock > 0 ? `${t.inStock} (${product.stock})` : t.outOfStock;

      const buttons: InlineButton[][] = [];
      if (product.stock > 0) {
        buttons.push([{ text: t.btnBuyNow, callback_data: `shop:buy:${product.id}` }]);
      }
      buttons.push([
        { text: t.btnBack, callback_data: `shop:cat:${product.category_id}` },
        { text: t.btnBackMenu, callback_data: 'menu:home' },
      ]);

      return {
        imageUrl: product.image_url || DEFAULT_IMAGES.shop,
        caption:
          `✨ ${name}\n\n${desc}\n\n` +
          `💰 ${t.priceLabel}: ${formatRupiah(product.price)}\n` +
          `📦 ${t.stockLabel}: ${statusText}\n` +
          `💳 Metode: QRIS`,
        buttons,
      };
    }

    // 4. SHOP -> BUY PRODUCT (CREATE PENDING ORDER + GENERATE QRIS)
    if (data.startsWith('shop:buy:')) {
      const prodId = Number(data.split(':')[2]);
      const product = this.db.getProduct(prodId);
      if (!product || product.stock <= 0) {
        return this.handleCallback(actor, `shop:prod:${prodId}`);
      }

      const order = this.db.createOrder(actor.telegramId, actor.username, product, 1);
      const qrisPayload = this.db.getSetting('qris_payload', 'YUESTOREBOT-QRIS');
      const customQrisImg = this.db.getSetting('qris_image_url', '');
      const qrImage =
        customQrisImg && customQrisImg !== DEFAULT_IMAGES.qris
          ? customQrisImg
          : await generateQrisDataUrl(qrisPayload, order.order_code, order.total_amount);

      const seller = this.getSellerHandle();
      const prodName = lang === 'id' ? product.name_id : product.name_en;

      return {
        imageUrl: qrImage,
        caption:
          `${t.qrisTitle}\n\n` +
          `🧾 Kode Pesanan: ${order.order_code}\n` +
          `🛍️ Produk: ${prodName}\n` +
          `💳 Total QRIS: ${formatRupiah(order.total_amount)}\n` +
          `👤 Penjual: @${seller}\n\n` +
          `${t.qrisInstructions}`,
        buttons: [
          [{ text: t.btnConfirmPaid, callback_data: `order:paid:${order.id}` }],
          [
            { text: `💬 Chat @${seller}`, url: `https://t.me/${seller}` },
            { text: t.btnCancelOrder, callback_data: `order:cancel:${order.id}` },
          ],
          [{ text: t.btnBackMenu, callback_data: 'menu:home' }],
        ],
      };
    }

    // 5. ORDER -> BUYER CONFIRMS QRIS PAYMENT (SENT TO @yumee_yue)
    if (data.startsWith('order:paid:')) {
      const orderId = Number(data.split(':')[2]);
      const order = this.db.markOrderAwaitingVerification(orderId, 'Buyer pressed I Have Paid');
      if (!order) {
        return this.handleCallback(actor, 'menu:orders');
      }

      const seller = this.getSellerHandle();
      const adminCaption =
        `🔔 Permintaan Verifikasi QRIS Baru\n\n` +
        `🧾 Kode: ${order.order_code}\n` +
        `👤 Pembeli: @${order.user_username || order.user_telegram_id} (${order.user_telegram_id})\n` +
        `🛍️ Produk: ${order.product_name}\n` +
        `💰 Total: ${formatRupiah(order.total_amount)}`;

      return {
        imageUrl: this.db.getSetting('orders_image', DEFAULT_IMAGES.orders),
        caption:
          `🧾 ${order.order_code} · ${order.product_name}\n` +
          `💰 ${formatRupiah(order.total_amount)}\n\n` +
          `${t.orderAwaitingCaption}`,
        buttons: [
          [{ text: `💬 Konfirmasi ke @${seller}`, url: `https://t.me/${seller}` }],
          [
            { text: t.btnOrders, callback_data: 'menu:orders' },
            { text: t.btnBackMenu, callback_data: 'menu:home' },
          ],
        ],
        toast: t.orderSubmittedToast,
        notifications: [
          {
            target: 'admin',
            imageUrl: this.db.getSetting('qris_image_url', DEFAULT_IMAGES.qris),
            caption: adminCaption,
            buttons: [
              [
                { text: '✅ Verifikasi & Kirim Produk', callback_data: `admin:verify_order:${order.id}` },
                { text: '❌ Tolak', callback_data: `admin:reject_order:${order.id}` },
              ],
            ],
          },
        ],
      };
    }

    if (data.startsWith('order:cancel:')) {
      const orderId = Number(data.split(':')[2]);
      this.db.rejectOrder(orderId, 'Cancelled by customer');
      return this.renderMainMenu(
        actor,
        lang === 'id' ? 'Pesanan dibatalkan.' : 'Order cancelled.'
      );
    }

    // 6. MY ORDERS
    if (data === 'menu:orders') {
      const orders = this.db.listOrders(actor.telegramId).slice(0, 6);
      const lines = orders.map((o) => {
        const badge =
          o.status === 'completed'
            ? '✅'
            : o.status === 'awaiting_verification'
              ? '⏳'
              : o.status === 'rejected'
                ? '❌'
                : '💳';
        return `${badge} ${o.order_code} — ${o.product_name} (${formatRupiah(o.total_amount)}) [${o.status}]`;
      });

      const buttons: InlineButton[][] = orders
        .filter((o) => o.status === 'completed')
        .slice(0, 3)
        .map((o) => [
          { text: `🎁 Lihat Produk ${o.order_code}`, callback_data: `order:view:${o.id}` },
        ]);

      buttons.push([
        { text: t.btnShop, callback_data: 'menu:shop' },
        { text: t.btnBackMenu, callback_data: 'menu:home' },
      ]);

      return {
        imageUrl: this.db.getSetting('orders_image', DEFAULT_IMAGES.orders),
        caption:
          orders.length > 0
            ? `${t.ordersTitle}\n\n${lines.join('\n')}`
            : `${t.ordersTitle}\n\n${t.ordersEmpty}`,
        buttons,
      };
    }

    if (data.startsWith('order:view:')) {
      const orderId = Number(data.split(':')[2]);
      const order = this.db.getOrder(orderId);
      if (!order || order.user_telegram_id !== actor.telegramId) {
        return this.handleCallback(actor, 'menu:orders');
      }
      return {
        imageUrl: this.db.getSetting('orders_image', DEFAULT_IMAGES.orders),
        caption:
          `${t.orderDeliveredTitle}\n\n` +
          `🧾 ${order.order_code}\n` +
          `🛍️ ${order.product_name}\n\n` +
          `🔑 Akses / Produk:\n${order.delivered_payload}\n\n` +
          `${t.orderThankYou}`,
        buttons: [
          [{ text: t.btnBack, callback_data: 'menu:orders' }],
          [{ text: t.btnBackMenu, callback_data: 'menu:home' }],
        ],
      };
    }

    // 7. PROFILE
    if (data === 'menu:profile') {
      const subs = this.db.listSubscriptions(actor.telegramId);
      const activeSub = subs.find((s) => s.status === 'Active');
      const subLine = activeSub
        ? `💎 VIP Active (${activeSub.plan_name}) · Exp ${activeSub.expires_at?.slice(0, 10)}`
        : lang === 'id'
          ? '💎 VIP: Belum aktif'
          : '💎 VIP: Not active';

      return {
        imageUrl: this.db.getSetting('profile_image', DEFAULT_IMAGES.profile),
        caption:
          `${t.profileTitle}\n\n` +
          `🪪 ID: ${actor.telegramId}\n` +
          `👤 Username: @${actor.username || 'guest'}\n` +
          `🌐 Bahasa: ${lang.toUpperCase()}\n` +
          `📦 Total Pesanan: ${user.order_count}\n` +
          `💳 Total Belanja: ${formatRupiah(user.total_spent)}\n` +
          `${subLine}`,
        buttons: [
          [
            { text: t.btnOrders, callback_data: 'menu:orders' },
            { text: t.btnSubs, callback_data: 'menu:subs' },
          ],
          [{ text: t.btnBackMenu, callback_data: 'menu:home' }],
        ],
      };
    }

    // 8. LANGUAGE
    if (data === 'menu:language') {
      return {
        imageUrl: this.db.getSetting('language_image', DEFAULT_IMAGES.language),
        caption: `${t.languageTitle}\n\n${t.languageChoose}`,
        buttons: [
          [
            { text: `🇮🇩 Indonesia ${lang === 'id' ? '✓' : ''}`, callback_data: 'lang:set:id' },
            { text: `🇬🇧 English ${lang === 'en' ? '✓' : ''}`, callback_data: 'lang:set:en' },
          ],
          [{ text: t.btnBackMenu, callback_data: 'menu:home' }],
        ],
      };
    }

    if (data === 'lang:set:id' || data === 'lang:set:en') {
      const nextLang: Lang = data.endsWith(':en') ? 'en' : 'id';
      this.db.setUserLanguage(actor.telegramId, nextLang);
      return this.renderMainMenu(actor, I18N[nextLang].languageUpdated);
    }

    // 9. BOT SUBSCRIPTION
    if (data === 'menu:subs') {
      const plans = this.db.listSubscriptionPlans(true);
      const mySubs = this.db.listSubscriptions(actor.telegramId);
      const latest = mySubs[0];
      const statusSummary = latest
        ? `\n\n📌 ${t.subsMyStatus}: ${latest.status} (${latest.plan_name}${
            latest.expires_at ? ` · Exp ${latest.expires_at.slice(0, 10)}` : ''
          })`
        : '';

      const rows: InlineButton[][] = plans.map((p) => [
        {
          text: `💎 ${lang === 'id' ? p.name_id : p.name_en} · ${formatRupiah(p.price)} (${p.duration_days}d)`,
          callback_data: `subs:buy:${p.id}`,
        },
      ]);
      rows.push([{ text: t.btnBackMenu, callback_data: 'menu:home' }]);

      return {
        imageUrl: this.db.getSetting('vip_image', DEFAULT_IMAGES.vip),
        caption: `${t.subsTitle}\n\n${t.subsDesc}${statusSummary}`,
        buttons: rows,
      };
    }

    if (data.startsWith('subs:buy:')) {
      const planId = Number(data.split(':')[2]);
      const plan = this.db.getSubscriptionPlan(planId);
      if (!plan) return this.handleCallback(actor, 'menu:subs');

      const sub = this.db.createSubscriptionRequest(actor.telegramId, actor.username, plan);
      const qrisPayload = this.db.getSetting('qris_payload', 'YUESTOREBOT-QRIS');
      const qrImage = await generateQrisDataUrl(qrisPayload, sub.sub_code, sub.amount);
      const adminHandle = this.getAdminHandle();

      return {
        imageUrl: qrImage,
        caption:
          `${t.qrisTitle} · ${sub.sub_code}\n\n` +
          `💎 Paket: ${lang === 'id' ? plan.name_id : plan.name_en} (${plan.duration_days} hari)\n` +
          `💳 Nominal: ${formatRupiah(sub.amount)}\n` +
          `Status: Pending\n\n` +
          `${t.qrisInstructions}`,
        buttons: [
          [{ text: t.btnConfirmPaid, callback_data: `subs:paid:${sub.id}` }],
          [
            { text: `💬 Hubungi @${adminHandle}`, url: `https://t.me/${adminHandle}` },
            { text: t.btnBack, callback_data: 'menu:subs' },
          ],
        ],
      };
    }

    if (data.startsWith('subs:paid:')) {
      const subId = Number(data.split(':')[2]);
      const sub = this.db.getSubscription(subId);
      if (!sub) return this.handleCallback(actor, 'menu:subs');
      const adminHandle = this.getAdminHandle();

      return {
        imageUrl: this.db.getSetting('vip_image', DEFAULT_IMAGES.vip),
        caption:
          `⏳ Permintaan Langganan ${sub.sub_code} (${sub.plan_name}) telah dikirim ke @${adminHandle}.\n` +
          `Status saat ini: Pending.`,
        buttons: [
          [{ text: t.btnSubs, callback_data: 'menu:subs' }],
          [{ text: t.btnBackMenu, callback_data: 'menu:home' }],
        ],
        toast: t.orderSubmittedToast,
        notifications: [
          {
            target: 'admin',
            imageUrl: this.db.getSetting('vip_image', DEFAULT_IMAGES.vip),
            caption:
              `💎 Permintaan Langganan Bot Baru\n\n` +
              `Kode: ${sub.sub_code}\n` +
              `User: @${sub.user_username || sub.user_telegram_id}\n` +
              `Paket: ${sub.plan_name}\n` +
              `Nominal: ${formatRupiah(sub.amount)}`,
            buttons: [
              [
                { text: '✅ Aktifkan Langganan', callback_data: `admin:verify_sub:${sub.id}` },
                { text: '❌ Tolak', callback_data: `admin:reject_sub:${sub.id}` },
              ],
            ],
          },
        ],
      };
    }

    // 10. CLONE BOT VIP
    if (data === 'menu:clone') {
      const clonePrice = Number(this.db.getSetting('clone_price', '75000'));
      const myClones = this.db.listClones(actor.telegramId);
      const cloneListText =
        myClones.length > 0
          ? `\n\n🤖 ${t.cloneMyList}:\n` +
            myClones
              .map(
                (c) =>
                  `• ${c.clone_code} (@${c.bot_username || 'pending_bot'}) · ${c.status}`
              )
              .join('\n')
          : '';

      return {
        imageUrl: this.db.getSetting('vip_image', DEFAULT_IMAGES.vip),
        caption:
          `${t.cloneTitle}\n\n${t.cloneDesc}\n\n` +
          `💳 Biaya Clone Bot VIP: ${formatRupiah(clonePrice)}${cloneListText}`,
        buttons: [
          [{ text: t.cloneRequestBtn, callback_data: 'clone:start' }],
          [{ text: t.btnBackMenu, callback_data: 'menu:home' }],
        ],
      };
    }

    if (data === 'clone:start') {
      this.db.setUserSession(actor.telegramId, 'awaiting_clone_token', {});
      return {
        imageUrl: this.db.getSetting('vip_image', DEFAULT_IMAGES.vip),
        caption: t.clonePromptToken,
        buttons: [[{ text: t.btnCancelOrder, callback_data: 'menu:clone' }]],
        awaitingInput: 'clone_token',
      };
    }

    if (data.startsWith('clone:paid:')) {
      const cloneId = Number(data.split(':')[2]);
      const clone = this.db.getClone(cloneId);
      if (!clone) return this.handleCallback(actor, 'menu:clone');
      const adminHandle = this.getAdminHandle();

      return {
        imageUrl: this.db.getSetting('vip_image', DEFAULT_IMAGES.vip),
        caption:
          `⏳ Pengajuan Clone Bot ${clone.clone_code} telah dikirim ke @${adminHandle}.\n` +
          `Setelah disetujui, instance bot terpisah dengan database SQLite sendiri akan langsung aktif!`,
        buttons: [
          [{ text: t.btnClone, callback_data: 'menu:clone' }],
          [{ text: t.btnBackMenu, callback_data: 'menu:home' }],
        ],
        toast: t.orderSubmittedToast,
        notifications: [
          {
            target: 'admin',
            imageUrl: this.db.getSetting('vip_image', DEFAULT_IMAGES.vip),
            caption:
              `🤖 Pengajuan Clone Bot VIP Baru\n\n` +
              `Kode: ${clone.clone_code}\n` +
              `Pemilik: @${clone.owner_username || clone.owner_telegram_id}\n` +
              `Bot: @${clone.bot_username || 'BotFather Token'}\n` +
              `Biaya: ${formatRupiah(clone.price)}`,
            buttons: [
              [
                { text: '✅ Setujui & Jalankan Clone', callback_data: `admin:verify_clone:${clone.id}` },
                { text: '❌ Tolak', callback_data: `admin:reject_clone:${clone.id}` },
              ],
            ],
          },
        ],
      };
    }

    // 11. CONTACT ADMIN
    if (data === 'menu:contact') {
      const adminHandle = this.getAdminHandle();
      return {
        imageUrl: this.db.getSetting('contact_image', DEFAULT_IMAGES.contact),
        caption: `${t.contactTitle}\n\n${t.contactBody}\n\n👑 Admin: @${adminHandle}`,
        buttons: [
          [{ text: `💬 Chat @${adminHandle}`, url: `https://t.me/${adminHandle}` }],
          [{ text: t.btnBackMenu, callback_data: 'menu:home' }],
        ],
      };
    }

    // 11b. HELP & ALL FEATURES GUIDE (BILINGUAL)
    if (data === 'menu:help') {
      const adminSection = this.isAdminActor(actor) ? `\n\n${t.helpAdminNote}` : '';
      return {
        imageUrl: this.db.getSetting('welcome_image', DEFAULT_IMAGES.welcome),
        caption: `${t.helpTitle}\n\n${t.helpBody}${adminSection}`,
        buttons: [
          [
            { text: t.btnShop, callback_data: 'menu:shop' },
            { text: t.btnOrders, callback_data: 'menu:orders' },
          ],
          [
            { text: t.btnLanguage, callback_data: 'menu:language' },
            { text: t.btnSubs, callback_data: 'menu:subs' },
          ],
          [
            { text: t.btnClone, callback_data: 'menu:clone' },
            { text: t.btnContact, callback_data: 'menu:contact' },
          ],
          ...(this.isAdminActor(actor)
            ? [[{ text: '🛡️ Panel Admin (@yumee_yue)', callback_data: 'admin:panel' }]]
            : []),
          [{ text: t.btnBackMenu, callback_data: 'menu:home' }],
        ],
      };
    }

    // 12. GROUP MODERATION BUTTONS (WARN / KICK / RESET)
    if (data.startsWith('group:')) {
      const parts = data.split(':');
      const action = parts[1];
      const chatId = parts[2] || '-1002026001';
      const targetUserId = parts[3] || '77001122';
      const targetUsername = parts[4] || 'member';

      if (action === 'panel') {
        const group = this.db.getGroup(chatId) || this.db.upsertGroup(chatId, 'YueStBot Community');
        const warns = this.db.listGroupWarns(chatId);
        const warnLines =
          warns.length > 0
            ? warns
                .slice(0, 6)
                .map((w) => `• @${w.user_username || w.user_telegram_id}: ${w.warn_count}/${group.max_warns} warn`)
                .join('\n')
            : lang === 'id'
              ? 'Belum ada catatan warn di grup ini.'
              : 'No warn records in this group yet.';

        return {
          imageUrl: this.db.getSetting('group_welcome_image', DEFAULT_IMAGES.groupWelcome),
          caption: `${t.groupModTitle} — ${group.title}\n\n${warnLines}`,
          buttons: [
            [
              {
                text: `${t.btnWarn} (@${targetUsername})`,
                callback_data: `group:warn:${chatId}:${targetUserId}:${targetUsername}`,
              },
              {
                text: `${t.btnKick} (@${targetUsername})`,
                callback_data: `group:kick:${chatId}:${targetUserId}:${targetUsername}`,
              },
            ],
            [
              {
                text: `${t.btnResetWarn} (@${targetUsername})`,
                callback_data: `group:reset:${chatId}:${targetUserId}:${targetUsername}`,
              },
            ],
            [{ text: t.btnBackMenu, callback_data: 'menu:home' }],
          ],
        };
      }

      if (action === 'warn') {
        const res = this.db.addGroupWarn(
          chatId,
          'YueStBot Community Lounge',
          targetUserId,
          targetUsername,
          'Warn via inline button'
        );
        return {
          imageUrl: this.db.getSetting('group_welcome_image', DEFAULT_IMAGES.groupWelcome),
          caption:
            `⚠️ @${targetUsername} diberi peringatan!\n` +
            `Jumlah Warn: ${res.warn.warn_count} / ${res.maxWarns}\n` +
            (res.shouldKick ? '🚫 Batas warn tercapai — pengguna otomatis di-kick!' : ''),
          buttons: [
            [
              {
                text: `${t.btnWarn} Lagi`,
                callback_data: `group:warn:${chatId}:${targetUserId}:${targetUsername}`,
              },
              {
                text: t.btnResetWarn,
                callback_data: `group:reset:${chatId}:${targetUserId}:${targetUsername}`,
              },
            ],
            [{ text: t.btnBack, callback_data: `group:panel:${chatId}:${targetUserId}:${targetUsername}` }],
          ],
          toast: `Warn ${res.warn.warn_count}/${res.maxWarns}`,
        };
      }

      if (action === 'reset') {
        this.db.resetGroupWarn(chatId, targetUserId);
        return {
          imageUrl: this.db.getSetting('group_welcome_image', DEFAULT_IMAGES.groupWelcome),
          caption: `♻️ Catatan warn untuk @${targetUsername} telah direset menjadi 0.`,
          buttons: [
            [{ text: t.btnBack, callback_data: `group:panel:${chatId}:${targetUserId}:${targetUsername}` }],
          ],
          toast: 'Warn count reset to 0',
        };
      }

      if (action === 'kick') {
        return {
          imageUrl: this.db.getSetting('group_goodbye_image', DEFAULT_IMAGES.groupGoodbye),
          caption: `🚫 @${targetUsername} telah dikeluarkan dari grup oleh moderator.`,
          buttons: [
            [{ text: t.btnBack, callback_data: `group:panel:${chatId}:${targetUserId}:${targetUsername}` }],
          ],
          toast: `User @${targetUsername} kicked`,
        };
      }
    }

    // 13. ADMIN TELEGRAM INLINE VERIFICATION CALLBACKS (@yumee_yue ONLY)
    if (data.startsWith('admin:')) {
      if (!this.isAdminActor(actor)) {
        return {
          imageUrl: this.db.getSetting('contact_image', DEFAULT_IMAGES.contact),
          caption: '⛔ Akses khusus admin @yumee_yue.',
          buttons: [[{ text: t.btnBackMenu, callback_data: 'menu:home' }]],
          toast: 'Unauthorized',
        };
      }

      const panelView = handleAdminPanelCallback(this.db, actor, data);
      if (panelView) {
        return panelView;
      }

      const [, action, idStr] = data.split(':');
      const targetId = Number(idStr);

      if (action === 'disable_clone') {
        const clone = this.db.updateCloneStatus(targetId, 'Disabled');
        if (clone) {
          const v = handleAdminPanelCallback(this.db, actor, 'admin:clones')!;
          v.toast = `Clone ${clone.clone_code} dinonaktifkan`;
          return v;
        }
      }

      if (action === 'reject_clone') {
        const clone = this.db.updateCloneStatus(targetId, 'Rejected');
        if (clone) {
          const v = handleAdminPanelCallback(this.db, actor, 'admin:clones')!;
          v.toast = `Clone ${clone.clone_code} ditolak`;
          return v;
        }
      }

      if (action === 'verify_order') {
        const result = this.db.verifyAndCompleteOrder(targetId);
        if (!result) {
          return this.renderMainMenu(actor, 'Order already processed or not found');
        }
        const { order, deliveryText } = result;
        const buyerLang = this.getLang(order.user_telegram_id);
        const bt = I18N[buyerLang];

        return {
          imageUrl: this.db.getSetting('orders_image', DEFAULT_IMAGES.orders),
          caption: `✅ Pesanan ${order.order_code} telah diverifikasi & produk dikirim ke @${order.user_username || order.user_telegram_id}.`,
          buttons: [[{ text: '⬅️ Panel Admin', callback_data: 'admin:orders' }]],
          toast: 'Order verified & delivered!',
          notifications: [
            {
              target: 'user',
              telegramId: order.user_telegram_id,
              imageUrl: this.db.getSetting('orders_image', DEFAULT_IMAGES.orders),
              caption:
                `${bt.orderDeliveredTitle}\n\n` +
                `🧾 ${order.order_code}\n` +
                `🛍️ ${order.product_name}\n\n` +
                `🔑 Produk Digital Anda:\n${deliveryText}\n\n` +
                `${bt.orderThankYou}`,
              buttons: [[{ text: bt.btnOrders, callback_data: 'menu:orders' }]],
            },
          ],
        };
      }

      if (action === 'reject_order') {
        const order = this.db.rejectOrder(targetId, 'Ditolak oleh admin @yumee_yue');
        if (!order) return this.renderMainMenu(actor, 'Order not found');
        return {
          imageUrl: this.db.getSetting('orders_image', DEFAULT_IMAGES.orders),
          caption: `❌ Pesanan ${order.order_code} ditolak.`,
          buttons: [[{ text: '⬅️ Panel Admin', callback_data: 'admin:orders' }]],
          toast: 'Order rejected',
          notifications: [
            {
              target: 'user',
              telegramId: order.user_telegram_id,
              imageUrl: this.db.getSetting('contact_image', DEFAULT_IMAGES.contact),
              caption: `❌ Maaf, pembayaran untuk pesanan ${order.order_code} belum dapat diverifikasi. Silakan hubungi @${this.getAdminHandle()}.`,
              buttons: [[{ text: t.btnContact, callback_data: 'menu:contact' }]],
            },
          ],
        };
      }

      if (action === 'verify_sub') {
        const sub = this.db.activateSubscription(targetId);
        if (!sub) return this.renderMainMenu(actor, 'Subscription not found');
        return {
          imageUrl: this.db.getSetting('vip_image', DEFAULT_IMAGES.vip),
          caption: `✅ Langganan ${sub.sub_code} diaktifkan hingga ${sub.expires_at?.slice(0, 10)}.`,
          buttons: [[{ text: '⬅️ Panel Admin', callback_data: 'admin:subs' }]],
          toast: 'Subscription activated!',
          notifications: [
            {
              target: 'user',
              telegramId: sub.user_telegram_id,
              imageUrl: this.db.getSetting('vip_image', DEFAULT_IMAGES.vip),
              caption: `🎉 Langganan VIP ${sub.plan_name} (${sub.sub_code}) Anda telah AKTIF hingga ${sub.expires_at?.slice(0, 10)}!`,
              buttons: [[{ text: t.btnSubs, callback_data: 'menu:subs' }]],
            },
          ],
        };
      }

      if (action === 'reject_sub') {
        const sub = this.db.rejectSubscription(targetId);
        if (!sub) return this.renderMainMenu(actor, 'Subscription not found');
        return {
          imageUrl: this.db.getSetting('vip_image', DEFAULT_IMAGES.vip),
          caption: `❌ Langganan ${sub.sub_code} ditolak.`,
          buttons: [[{ text: '⬅️ Panel Admin', callback_data: 'admin:subs' }]],
          toast: 'Subscription rejected',
        };
      }
    }

    return this.renderMainMenu(actor);
  }

  public async handleTextInput(
    actor: BotActor,
    text: string,
    botUsernameResolver?: (token: string) => Promise<string | null>
  ): Promise<BotView | null> {
    const user = this.db.upsertUser(actor.telegramId, actor.username, actor.fullName);
    const lang: Lang = user.language === 'en' ? 'en' : 'id';
    const t = I18N[lang];
    const session = this.db.getUserSession(actor.telegramId);

    if (session.state === 'awaiting_clone_token') {
      const cleaned = text.trim();
      const tokenRegex = /^\d{6,15}:[A-Za-z0-9_-]{30,60}$/;
      if (!tokenRegex.test(cleaned)) {
        return {
          imageUrl: this.db.getSetting('vip_image', DEFAULT_IMAGES.vip),
          caption: t.cloneInvalidToken,
          buttons: [[{ text: t.btnCancelOrder, callback_data: 'menu:clone' }]],
          awaitingInput: 'clone_token',
        };
      }

      let resolvedBotUsername = 'YuStoreCloneBot';
      if (botUsernameResolver) {
        const verified = await botUsernameResolver(cleaned);
        if (verified) resolvedBotUsername = verified;
      }

      const clonePrice = Number(this.db.getSetting('clone_price', '75000'));
      const clone = this.db.createCloneRequest({
        ownerTelegramId: actor.telegramId,
        ownerUsername: actor.username,
        botUsername: resolvedBotUsername,
        encryptedToken: encryptBotToken(cleaned),
        maskedToken: maskBotToken(cleaned),
        price: clonePrice,
      });

      this.db.setUserSession(actor.telegramId, 'idle', {});

      const qrisPayload = this.db.getSetting('qris_payload', 'YUESTOREBOT-QRIS');
      const qrImage = await generateQrisDataUrl(qrisPayload, clone.clone_code, clone.price);
      const adminHandle = this.getAdminHandle();

      return {
        imageUrl: qrImage,
        caption:
          `${t.cloneCreatedQris}\n\n` +
          `🤖 Kode Clone: ${clone.clone_code}\n` +
          `🤖 Bot: @${clone.bot_username}\n` +
          `🔐 Token: ${clone.token_masked} (Terenkripsi)\n` +
          `💳 Biaya QRIS: ${formatRupiah(clone.price)}\n\n` +
          `${t.qrisInstructions}`,
        buttons: [
          [{ text: t.btnConfirmPaid, callback_data: `clone:paid:${clone.id}` }],
          [
            { text: `💬 Hubungi @${adminHandle}`, url: `https://t.me/${adminHandle}` },
            { text: t.btnBack, callback_data: 'menu:clone' },
          ],
        ],
        awaitingInput: null,
      };
    }

    if (session.state.startsWith('admin_') && this.isAdminActor(actor)) {
      const adminView = handleAdminMediaOrText(
        this.db,
        actor,
        session.state,
        session.payload,
        text,
        false
      );
      if (adminView) return adminView;
    }

    return null;
  }

  public async handlePhotoInput(actor: BotActor, imageUrl: string): Promise<BotView | null> {
    this.db.upsertUser(actor.telegramId, actor.username, actor.fullName);
    const session = this.db.getUserSession(actor.telegramId);
    if (session.state.startsWith('admin_') && this.isAdminActor(actor)) {
      return handleAdminMediaOrText(
        this.db,
        actor,
        session.state,
        session.payload,
        imageUrl,
        true
      );
    }
    return null;
  }
}
