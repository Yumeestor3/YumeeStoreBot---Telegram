import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const DEFAULT_IMAGES = {
  welcome: '/src/assets/images/yuest_welcome_banner_1796495374158.jpg',
  shop: '/src/assets/images/yuest_shop_catalog_1796495373861.jpg',
  orders: '/src/assets/images/yuest_orders_bag_1796495373601.jpg',
  profile: '/src/assets/images/yuest_vip_clone_1796495375148.jpg',
  language: '/src/assets/images/yuest_welcome_banner_1796495374158.jpg',
  vip: '/src/assets/images/yuest_vip_clone_1796495375148.jpg',
  qris: '/src/assets/images/yuest_payment_qris_1796495374864.jpg',
  contact: '/src/assets/images/yuest_orders_bag_1796495373601.jpg',
  groupWelcome: '/src/assets/images/yuest_group_welcome_1796495375174.jpg',
  groupGoodbye: '/src/assets/images/yuest_group_welcome_1796495375174.jpg',
};

export interface CategoryRecord {
  id: number;
  name_id: string;
  name_en: string;
  description_id: string;
  description_en: string;
  image_url: string;
  sort_order: number;
  is_active: number;
}

export interface ProductRecord {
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
  created_at: string;
}

export interface OrderRecord {
  id: number;
  order_code: string;
  user_telegram_id: string;
  user_username: string;
  product_id: number;
  product_name: string;
  quantity: number;
  total_amount: number;
  payment_method: string;
  payment_proof_note: string;
  status: 'pending_payment' | 'awaiting_verification' | 'completed' | 'rejected';
  delivered_payload: string;
  created_at: string;
  verified_at: string | null;
}

export interface SubscriptionPlanRecord {
  id: number;
  name_id: string;
  name_en: string;
  description_id: string;
  description_en: string;
  price: number;
  duration_days: number;
  image_url: string;
  is_active: number;
}

export interface SubscriptionRecord {
  id: number;
  sub_code: string;
  user_telegram_id: string;
  user_username: string;
  plan_id: number;
  plan_name: string;
  amount: number;
  status: 'Pending' | 'Active' | 'Expired' | 'Rejected';
  starts_at: string | null;
  expires_at: string | null;
  reminded_before_expiry: number;
  created_at: string;
}

export interface CloneRecord {
  id: number;
  clone_code: string;
  owner_telegram_id: string;
  owner_username: string;
  bot_username: string;
  bot_token_encrypted: string;
  token_masked: string;
  price: number;
  status: 'Pending' | 'Active' | 'Disabled' | 'Rejected';
  db_path: string;
  created_at: string;
  approved_at: string | null;
}

export interface UserRecord {
  telegram_id: string;
  username: string;
  full_name: string;
  language: 'id' | 'en';
  total_spent: number;
  order_count: number;
  is_banned: number;
  created_at: string;
  last_active_at: string;
}

export interface GroupRecord {
  chat_id: string;
  title: string;
  type: string;
  welcome_enabled: number;
  goodbye_enabled: number;
  max_warns: number;
  joined_at: string;
}

export interface GroupWarnRecord {
  id: number;
  chat_id: string;
  chat_title: string;
  user_telegram_id: string;
  user_username: string;
  warn_count: number;
  last_reason: string;
  updated_at: string;
}

export interface BroadcastLogRecord {
  id: number;
  product_id: number;
  product_name: string;
  target_chat_id: string;
  status: string;
  sent_at: string;
}

export class StoreDatabase {
  public db: DatabaseSync;
  public dbPath: string;
  public isClone: boolean;

  constructor(dbPath: string, isClone = false) {
    this.dbPath = dbPath;
    this.isClone = isClone;
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
    this.seedDefaultsIfEmpty();
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        telegram_id TEXT PRIMARY KEY,
        username TEXT NOT NULL DEFAULT '',
        full_name TEXT NOT NULL DEFAULT '',
        language TEXT NOT NULL DEFAULT 'id',
        total_spent REAL NOT NULL DEFAULT 0,
        order_count INTEGER NOT NULL DEFAULT 0,
        is_banned INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        last_active_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name_id TEXT NOT NULL,
        name_en TEXT NOT NULL,
        description_id TEXT NOT NULL DEFAULT '',
        description_en TEXT NOT NULL DEFAULT '',
        image_url TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category_id INTEGER NOT NULL,
        name_id TEXT NOT NULL,
        name_en TEXT NOT NULL,
        description_id TEXT NOT NULL,
        description_en TEXT NOT NULL,
        price REAL NOT NULL,
        stock INTEGER NOT NULL DEFAULT 0,
        image_url TEXT NOT NULL,
        delivery_items TEXT NOT NULL DEFAULT '',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_code TEXT NOT NULL UNIQUE,
        user_telegram_id TEXT NOT NULL,
        user_username TEXT NOT NULL DEFAULT '',
        product_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        total_amount REAL NOT NULL,
        payment_method TEXT NOT NULL DEFAULT 'QRIS',
        payment_proof_note TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending_payment',
        delivered_payload TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        verified_at TEXT
      );

      CREATE TABLE IF NOT EXISTS subscription_plans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name_id TEXT NOT NULL,
        name_en TEXT NOT NULL,
        description_id TEXT NOT NULL,
        description_en TEXT NOT NULL,
        price REAL NOT NULL,
        duration_days INTEGER NOT NULL,
        image_url TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS subscriptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sub_code TEXT NOT NULL UNIQUE,
        user_telegram_id TEXT NOT NULL,
        user_username TEXT NOT NULL DEFAULT '',
        plan_id INTEGER NOT NULL,
        plan_name TEXT NOT NULL,
        amount REAL NOT NULL,
        status TEXT NOT NULL DEFAULT 'Pending',
        starts_at TEXT,
        expires_at TEXT,
        reminded_before_expiry INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS clones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        clone_code TEXT NOT NULL UNIQUE,
        owner_telegram_id TEXT NOT NULL,
        owner_username TEXT NOT NULL DEFAULT '',
        bot_username TEXT NOT NULL DEFAULT '',
        bot_token_encrypted TEXT NOT NULL,
        token_masked TEXT NOT NULL,
        price REAL NOT NULL DEFAULT 75000,
        status TEXT NOT NULL DEFAULT 'Pending',
        db_path TEXT NOT NULL,
        created_at TEXT NOT NULL,
        approved_at TEXT
      );

      CREATE TABLE IF NOT EXISTS groups (
        chat_id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'supergroup',
        welcome_enabled INTEGER NOT NULL DEFAULT 1,
        goodbye_enabled INTEGER NOT NULL DEFAULT 1,
        max_warns INTEGER NOT NULL DEFAULT 3,
        joined_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS group_warns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        chat_id TEXT NOT NULL,
        chat_title TEXT NOT NULL DEFAULT '',
        user_telegram_id TEXT NOT NULL,
        user_username TEXT NOT NULL DEFAULT '',
        warn_count INTEGER NOT NULL DEFAULT 0,
        last_reason TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL,
        UNIQUE(chat_id, user_telegram_id)
      );

      CREATE TABLE IF NOT EXISTS broadcast_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        target_chat_id TEXT NOT NULL,
        status TEXT NOT NULL,
        sent_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS user_sessions (
        user_telegram_id TEXT PRIMARY KEY,
        state TEXT NOT NULL DEFAULT 'idle',
        payload TEXT NOT NULL DEFAULT '{}',
        updated_at TEXT NOT NULL
      );
    `);
  }

  private seedDefaultsIfEmpty() {
    const defaultSettings: Record<string, string> = {
      bot_name: this.isClone ? 'YuStoreBot Clone' : 'YueStBot / YuStoreBot',
      admin_username: process.env.ADMIN_USERNAME || 'yumee_yue',
      seller_username: process.env.ADMIN_USERNAME || 'yumee_yue',
      qris_payload: '00020101021126610016ID.CO.QRIS.WWW01189360050300000898120214YUESTOREBOT0010303UMI51440014ID.CO.QRIS.WWW0215ID10200300400500303UMI5204573253033605802ID5912YuStoreBot6007Jakarta6105101106304A1B2',
      qris_image_url: DEFAULT_IMAGES.qris,
      clone_price: '75000',
      default_language: 'id',
      welcome_image: DEFAULT_IMAGES.welcome,
      shop_image: DEFAULT_IMAGES.shop,
      orders_image: DEFAULT_IMAGES.orders,
      profile_image: DEFAULT_IMAGES.profile,
      language_image: DEFAULT_IMAGES.language,
      vip_image: DEFAULT_IMAGES.vip,
      contact_image: DEFAULT_IMAGES.contact,
      group_welcome_image: DEFAULT_IMAGES.groupWelcome,
      group_goodbye_image: DEFAULT_IMAGES.groupGoodbye,
      welcome_caption_id:
        '🌸 Selamat datang di YueStBot · YuStoreBot!\nButik digital pastel dengan pengiriman otomatis & pembayaran QRIS instan.',
      welcome_caption_en:
        '🌸 Welcome to YueStBot · YuStoreBot!\nPastel digital boutique with automated fulfillment & instant QRIS checkout.',
      group_welcome_caption_id:
        '🌸 Selamat datang {user} di {group}! Semoga betah & patuhi peraturan grup ya.',
      group_welcome_caption_en:
        '🌸 Welcome {user} to {group}! Enjoy your stay and please follow the group rules.',
      group_goodbye_caption_id:
        '🌷 Sampai jumpa {user}, terima kasih telah bergabung di {group}.',
      group_goodbye_caption_en:
        '🌷 Goodbye {user}, thank you for being with {group}.',
      broadcast_interval_hours: '0',
      broadcast_target_chat_id: 'all',
      broadcast_product_id: 'auto',
      broadcast_header_text: '',
      broadcast_custom_title: '',
      broadcast_custom_description: '',
      broadcast_button_text: '',
      broadcast_custom_image: '',
      last_broadcast_at: '',
    };

    const insertSetting = this.db.prepare(
      'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
    );
    for (const [key, value] of Object.entries(defaultSettings)) {
      insertSetting.run(key, value);
    }

    const catCount = (this.db.prepare('SELECT COUNT(*) as c FROM categories').get() as { c: number }).c;
    if (catCount === 0) {
      const now = new Date().toISOString();
      const insertCat = this.db.prepare(
        `INSERT INTO categories (name_id, name_en, description_id, description_en, image_url, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`
      );
      const c1 = Number(
        insertCat.run(
          'Desain & Produktivitas',
          'Design & Productivity',
          'Lisensi kreatif & alat desain premium siap pakai.',
          'Creative licenses & ready-to-use premium design suites.',
          DEFAULT_IMAGES.shop,
          1
        ).lastInsertRowid
      );
      const c2 = Number(
        insertCat.run(
          'Hiburan & Streaming',
          'Entertainment & Streaming',
          'Akses hiburan digital bergaransi & pengiriman cepat.',
          'Guaranteed digital entertainment passes with fast delivery.',
          DEFAULT_IMAGES.welcome,
          2
        ).lastInsertRowid
      );
      const c3 = Number(
        insertCat.run(
          'Kredit AI & Developer',
          'AI & Developer Credits',
          'Voucher produktivitas AI dan paket utilitas cloud.',
          'AI productivity vouchers and developer utility packs.',
          DEFAULT_IMAGES.vip,
          3
        ).lastInsertRowid
      );

      const insertProd = this.db.prepare(
        `INSERT INTO products (category_id, name_id, name_en, description_id, description_en, price, stock, image_url, delivery_items, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      );

      insertProd.run(
        c1,
        'Canva Pro Edu / Team (1 Tahun)',
        'Canva Pro Team Pass (1 Year)',
        'Akses penuh Brand Kit, Magic Resize, ratusan template pastel & ekspor transparan.',
        'Full Brand Kit, Magic Resize, pastel templates & transparent export.',
        25000,
        14,
        DEFAULT_IMAGES.shop,
        [
          'INVITE-CANVA-YUE-8841 | Link: https://canva.com/brand/join?code=YUE8841',
          'INVITE-CANVA-YUE-8842 | Link: https://canva.com/brand/join?code=YUE8842',
          'INVITE-CANVA-YUE-8843 | Link: https://canva.com/brand/join?code=YUE8843',
          'INVITE-CANVA-YUE-8844 | Link: https://canva.com/brand/join?code=YUE8844',
        ].join('\n'),
        now
      );

      insertProd.run(
        c1,
        'CapCut Pro Private (30 Hari)',
        'CapCut Pro Private (30 Days)',
        'Akun private tanpa watermark, efek AI & transisi sinematik 4K.',
        'Private account without watermark, AI effects & 4K transitions.',
        32000,
        9,
        DEFAULT_IMAGES.orders,
        [
          'EMAIL: yue.cc101@store.id | PASS: PastelPink#2026',
          'EMAIL: yue.cc102@store.id | PASS: SkyBlue#2026',
          'EMAIL: yue.cc103@store.id | PASS: YueStore#901',
        ].join('\n'),
        now
      );

      insertProd.run(
        c2,
        'Spotify Premium Individual (3 Bulan)',
        'Spotify Premium Individual (3 Months)',
        'Streaming musik bebas iklan, audio lossless, dan unduhan offline.',
        'Ad-free music streaming, high-bitrate audio, and offline downloads.',
        45000,
        12,
        DEFAULT_IMAGES.welcome,
        [
          'REDEEM-SPOT-YUE-5501 (3 Months Individual)',
          'REDEEM-SPOT-YUE-5502 (3 Months Individual)',
          'REDEEM-SPOT-YUE-5503 (3 Months Individual)',
        ].join('\n'),
        now
      );

      insertProd.run(
        c2,
        'Netflix Ultra HD 4K Shared Profile (30 Hari)',
        'Netflix Ultra HD 4K Profile (30 Days)',
        '1 Profil pribadi + PIN aman, kualitas 4K HDR, garansi penuh 30 hari.',
        '1 Dedicated profile + PIN lock, 4K HDR quality, 30-day warranty.',
        38000,
        7,
        DEFAULT_IMAGES.orders,
        [
          'EMAIL: nf.yue01@store.id | PASS: Velvet4K! | PROFILE: Yue-1 | PIN: 1402',
          'EMAIL: nf.yue02@store.id | PASS: Velvet4K! | PROFILE: Yue-2 | PIN: 2809',
        ].join('\n'),
        now
      );

      insertProd.run(
        c3,
        'Notion Plus + AI Add-on (6 Bulan)',
        'Notion Plus + AI Add-on (6 Months)',
        'Workspace tak terbatas dengan asisten penulisan & ringkasan dokumen.',
        'Unlimited workspace blocks with document writing & summary add-on.',
        65000,
        6,
        DEFAULT_IMAGES.vip,
        [
          'LICENSE-NOTION-YUE-9910-PRO',
          'LICENSE-NOTION-YUE-9911-PRO',
        ].join('\n'),
        now
      );
    }

    const planCount = (this.db.prepare('SELECT COUNT(*) as c FROM subscription_plans').get() as { c: number }).c;
    if (planCount === 0) {
      const insertPlan = this.db.prepare(
        `INSERT INTO subscription_plans (name_id, name_en, description_id, description_en, price, duration_days, image_url, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
      );
      insertPlan.run(
        'Pastel Starter (30 Hari)',
        'Pastel Starter (30 Days)',
        'Akses VIP bulanan dengan diskon member 10% dan pengingat perpanjangan.',
        'Monthly VIP access with 10% member discount and renewal reminders.',
        35000,
        30,
        DEFAULT_IMAGES.vip
      );
      insertPlan.run(
        'Sky Studio Pro (90 Hari)',
        'Sky Studio Pro (90 Days)',
        'Langganan 3 bulan prioritas pengiriman instan & akses rilis produk awal.',
        '3-month priority instant fulfillment & early product drop access.',
        90000,
        90,
        DEFAULT_IMAGES.vip
      );
      insertPlan.run(
        'Yue Sovereign VIP (365 Hari)',
        'Yue Sovereign VIP (365 Days)',
        'Paket VIP tahunan penuh dengan dukungan prioritas @yumee_yue.',
        'Full annual VIP pass with direct priority support from @yumee_yue.',
        290000,
        365,
        DEFAULT_IMAGES.vip
      );
    }

    const groupCount = (this.db.prepare('SELECT COUNT(*) as c FROM groups').get() as { c: number }).c;
    if (groupCount === 0) {
      this.db
        .prepare(
          `INSERT INTO groups (chat_id, title, type, welcome_enabled, goodbye_enabled, max_warns, joined_at)
           VALUES (?, ?, 'supergroup', 1, 1, 3, ?)`
        )
        .run('-1002026001', 'YueStBot Community Lounge', new Date().toISOString());
    }

    const userCount = (this.db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
    if (userCount === 0) {
      const now = new Date().toISOString();
      this.db
        .prepare(
          `INSERT INTO users (telegram_id, username, full_name, language, total_spent, order_count, is_banned, created_at, last_active_at)
           VALUES (?, ?, ?, 'id', 0, 0, 0, ?, ?)`
        )
        .run('77001122', 'pastel_guest', 'Ayu Lestari', now, now);
    }
  }

  // Settings helpers
  getAllSettings(): Record<string, string> {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as Array<{
      key: string;
      value: string;
    }>;
    const out: Record<string, string> = {};
    for (const r of rows) {
      out[r.key] = r.value;
    }
    return out;
  }

  getSetting(key: string, fallback = ''): string {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row ? row.value : fallback;
  }

  setSetting(key: string, value: string) {
    this.db
      .prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      )
      .run(key, value);
  }

  // User helpers
  upsertUser(telegramId: string, username: string, fullName: string): UserRecord {
    const now = new Date().toISOString();
    const existing = this.getUser(telegramId);
    if (existing) {
      this.db
        .prepare(
          'UPDATE users SET username = ?, full_name = ?, last_active_at = ? WHERE telegram_id = ?'
        )
        .run(username || existing.username, fullName || existing.full_name, now, telegramId);
      return this.getUser(telegramId)!;
    }
    const defaultLang = this.getSetting('default_language', 'id') === 'en' ? 'en' : 'id';
    this.db
      .prepare(
        `INSERT INTO users (telegram_id, username, full_name, language, total_spent, order_count, is_banned, created_at, last_active_at)
         VALUES (?, ?, ?, ?, 0, 0, 0, ?, ?)`
      )
      .run(telegramId, username || '', fullName || 'Telegram User', defaultLang, now, now);
    return this.getUser(telegramId)!;
  }

  getUser(telegramId: string): UserRecord | undefined {
    return this.db
      .prepare('SELECT * FROM users WHERE telegram_id = ?')
      .get(telegramId) as UserRecord | undefined;
  }

  listUsers(): UserRecord[] {
    return this.db
      .prepare('SELECT * FROM users ORDER BY last_active_at DESC')
      .all() as unknown as UserRecord[];
  }

  setUserLanguage(telegramId: string, lang: 'id' | 'en') {
    this.db.prepare('UPDATE users SET language = ? WHERE telegram_id = ?').run(lang, telegramId);
  }

  setUserBan(telegramId: string, banned: boolean) {
    this.db
      .prepare('UPDATE users SET is_banned = ? WHERE telegram_id = ?')
      .run(banned ? 1 : 0, telegramId);
  }

  // Session state helpers (for multi-step button flows)
  getUserSession(telegramId: string): { state: string; payload: Record<string, string> } {
    const row = this.db
      .prepare('SELECT state, payload FROM user_sessions WHERE user_telegram_id = ?')
      .get(telegramId) as { state: string; payload: string } | undefined;
    if (!row) return { state: 'idle', payload: {} };
    try {
      return { state: row.state, payload: JSON.parse(row.payload || '{}') };
    } catch {
      return { state: row.state, payload: {} };
    }
  }

  setUserSession(telegramId: string, state: string, payload: Record<string, string> = {}) {
    this.db
      .prepare(
        `INSERT INTO user_sessions (user_telegram_id, state, payload, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(user_telegram_id) DO UPDATE SET state = excluded.state, payload = excluded.payload, updated_at = excluded.updated_at`
      )
      .run(telegramId, state, JSON.stringify(payload), new Date().toISOString());
  }

  // Categories
  listCategories(activeOnly = false): CategoryRecord[] {
    const sql = activeOnly
      ? 'SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
      : 'SELECT * FROM categories ORDER BY sort_order ASC, id ASC';
    return this.db.prepare(sql).all() as unknown as CategoryRecord[];
  }

  getCategory(id: number): CategoryRecord | undefined {
    return this.db
      .prepare('SELECT * FROM categories WHERE id = ?')
      .get(id) as CategoryRecord | undefined;
  }

  createCategory(data: Omit<CategoryRecord, 'id'>): CategoryRecord {
    const res = this.db
      .prepare(
        `INSERT INTO categories (name_id, name_en, description_id, description_en, image_url, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.name_id,
        data.name_en,
        data.description_id,
        data.description_en,
        data.image_url || DEFAULT_IMAGES.shop,
        data.sort_order ?? 0,
        data.is_active ?? 1
      );
    return this.getCategory(Number(res.lastInsertRowid))!;
  }

  updateCategory(id: number, data: Partial<CategoryRecord>) {
    const existing = this.getCategory(id);
    if (!existing) return null;
    this.db
      .prepare(
        `UPDATE categories
         SET name_id = ?, name_en = ?, description_id = ?, description_en = ?, image_url = ?, sort_order = ?, is_active = ?
         WHERE id = ?`
      )
      .run(
        data.name_id ?? existing.name_id,
        data.name_en ?? existing.name_en,
        data.description_id ?? existing.description_id,
        data.description_en ?? existing.description_en,
        data.image_url ?? existing.image_url,
        data.sort_order ?? existing.sort_order,
        data.is_active ?? existing.is_active,
        id
      );
    return this.getCategory(id);
  }

  deleteCategory(id: number) {
    this.db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  }

  // Products
  listProducts(categoryId?: number, activeOnly = false): ProductRecord[] {
    if (categoryId !== undefined) {
      const sql = activeOnly
        ? 'SELECT * FROM products WHERE category_id = ? AND is_active = 1 ORDER BY id DESC'
        : 'SELECT * FROM products WHERE category_id = ? ORDER BY id DESC';
      return this.db.prepare(sql).all(categoryId) as unknown as ProductRecord[];
    }
    const sql = activeOnly
      ? 'SELECT * FROM products WHERE is_active = 1 ORDER BY id DESC'
      : 'SELECT * FROM products ORDER BY id DESC';
    return this.db.prepare(sql).all() as unknown as ProductRecord[];
  }

  getProduct(id: number): ProductRecord | undefined {
    return this.db
      .prepare('SELECT * FROM products WHERE id = ?')
      .get(id) as ProductRecord | undefined;
  }

  createProduct(data: Omit<ProductRecord, 'id' | 'created_at'>): ProductRecord {
    const res = this.db
      .prepare(
        `INSERT INTO products (category_id, name_id, name_en, description_id, description_en, price, stock, image_url, delivery_items, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.category_id,
        data.name_id,
        data.name_en,
        data.description_id,
        data.description_en,
        data.price,
        data.stock,
        data.image_url || DEFAULT_IMAGES.shop,
        data.delivery_items || '',
        data.is_active ?? 1,
        new Date().toISOString()
      );
    return this.getProduct(Number(res.lastInsertRowid))!;
  }

  updateProduct(id: number, data: Partial<ProductRecord>) {
    const existing = this.getProduct(id);
    if (!existing) return null;
    this.db
      .prepare(
        `UPDATE products
         SET category_id = ?, name_id = ?, name_en = ?, description_id = ?, description_en = ?, price = ?, stock = ?, image_url = ?, delivery_items = ?, is_active = ?
         WHERE id = ?`
      )
      .run(
        data.category_id ?? existing.category_id,
        data.name_id ?? existing.name_id,
        data.name_en ?? existing.name_en,
        data.description_id ?? existing.description_id,
        data.description_en ?? existing.description_en,
        data.price ?? existing.price,
        data.stock ?? existing.stock,
        data.image_url ?? existing.image_url,
        data.delivery_items ?? existing.delivery_items,
        data.is_active ?? existing.is_active,
        id
      );
    return this.getProduct(id);
  }

  deleteProduct(id: number) {
    this.db.prepare('DELETE FROM products WHERE id = ?').run(id);
  }

  // Orders
  listOrders(userTelegramId?: string): OrderRecord[] {
    if (userTelegramId) {
      return this.db
        .prepare('SELECT * FROM orders WHERE user_telegram_id = ? ORDER BY id DESC')
        .all(userTelegramId) as unknown as OrderRecord[];
    }
    return this.db
      .prepare('SELECT * FROM orders ORDER BY id DESC')
      .all() as unknown as OrderRecord[];
  }

  getOrder(id: number): OrderRecord | undefined {
    return this.db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as OrderRecord | undefined;
  }

  createOrder(
    userTelegramId: string,
    userUsername: string,
    product: ProductRecord,
    quantity = 1
  ): OrderRecord {
    const orderCode = `YUE-${Math.random().toString(36).slice(2, 6).toUpperCase()}${Date.now()
      .toString()
      .slice(-3)}`;
    const total = product.price * quantity;
    const res = this.db
      .prepare(
        `INSERT INTO orders (order_code, user_telegram_id, user_username, product_id, product_name, quantity, total_amount, payment_method, payment_proof_note, status, delivered_payload, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'QRIS', '', 'pending_payment', '', ?)`
      )
      .run(
        orderCode,
        userTelegramId,
        userUsername,
        product.id,
        product.name_id,
        quantity,
        total,
        new Date().toISOString()
      );
    return this.getOrder(Number(res.lastInsertRowid))!;
  }

  markOrderAwaitingVerification(orderId: number, note = 'QRIS Payment Confirmed by Buyer'): OrderRecord | undefined {
    this.db
      .prepare(
        `UPDATE orders SET status = 'awaiting_verification', payment_proof_note = ? WHERE id = ? AND status = 'pending_payment'`
      )
      .run(note, orderId);
    return this.getOrder(orderId);
  }

  verifyAndCompleteOrder(orderId: number, customDelivery?: string): { order: OrderRecord; deliveryText: string } | null {
    const order = this.getOrder(orderId);
    if (!order || order.status === 'completed') return null;

    const product = this.getProduct(order.product_id);
    let deliveryText = customDelivery?.trim() || '';

    if (product) {
      const lines = product.delivery_items
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

      if (!deliveryText) {
        if (lines.length > 0) {
          const taken = lines.slice(0, order.quantity);
          const remaining = lines.slice(order.quantity);
          deliveryText = taken.join('\n');
          this.db
            .prepare('UPDATE products SET delivery_items = ? WHERE id = ?')
            .run(remaining.join('\n'), product.id);
        } else {
          deliveryText = `LICENSE-${order.order_code}-${Math.random()
            .toString(36)
            .slice(2, 8)
            .toUpperCase()}`;
        }
      }

      const nextStock = Math.max(0, product.stock - order.quantity);
      this.db.prepare('UPDATE products SET stock = ? WHERE id = ?').run(nextStock, product.id);
    } else if (!deliveryText) {
      deliveryText = `DIGITAL-ACCESS-${order.order_code}`;
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE orders SET status = 'completed', delivered_payload = ?, verified_at = ? WHERE id = ?`
      )
      .run(deliveryText, now, orderId);

    this.db
      .prepare(
        `UPDATE users SET total_spent = total_spent + ?, order_count = order_count + 1 WHERE telegram_id = ?`
      )
      .run(order.total_amount, order.user_telegram_id);

    return { order: this.getOrder(orderId)!, deliveryText };
  }

  rejectOrder(orderId: number, reason = 'Payment not verified'): OrderRecord | undefined {
    this.db
      .prepare(
        `UPDATE orders SET status = 'rejected', payment_proof_note = ?, verified_at = ? WHERE id = ?`
      )
      .run(reason, new Date().toISOString(), orderId);
    return this.getOrder(orderId);
  }

  // Subscription plans & subscriptions
  listSubscriptionPlans(activeOnly = false): SubscriptionPlanRecord[] {
    const sql = activeOnly
      ? 'SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY price ASC'
      : 'SELECT * FROM subscription_plans ORDER BY price ASC';
    return this.db.prepare(sql).all() as unknown as SubscriptionPlanRecord[];
  }

  getSubscriptionPlan(id: number): SubscriptionPlanRecord | undefined {
    return this.db
      .prepare('SELECT * FROM subscription_plans WHERE id = ?')
      .get(id) as SubscriptionPlanRecord | undefined;
  }

  createSubscriptionPlan(data: Omit<SubscriptionPlanRecord, 'id'>): SubscriptionPlanRecord {
    const res = this.db
      .prepare(
        `INSERT INTO subscription_plans (name_id, name_en, description_id, description_en, price, duration_days, image_url, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.name_id,
        data.name_en,
        data.description_id,
        data.description_en,
        data.price,
        data.duration_days,
        data.image_url || DEFAULT_IMAGES.vip,
        data.is_active ?? 1
      );
    return this.getSubscriptionPlan(Number(res.lastInsertRowid))!;
  }

  updateSubscriptionPlan(id: number, data: Partial<SubscriptionPlanRecord>) {
    const existing = this.getSubscriptionPlan(id);
    if (!existing) return null;
    this.db
      .prepare(
        `UPDATE subscription_plans
         SET name_id = ?, name_en = ?, description_id = ?, description_en = ?, price = ?, duration_days = ?, image_url = ?, is_active = ?
         WHERE id = ?`
      )
      .run(
        data.name_id ?? existing.name_id,
        data.name_en ?? existing.name_en,
        data.description_id ?? existing.description_id,
        data.description_en ?? existing.description_en,
        data.price ?? existing.price,
        data.duration_days ?? existing.duration_days,
        data.image_url ?? existing.image_url,
        data.is_active ?? existing.is_active,
        id
      );
    return this.getSubscriptionPlan(id);
  }

  listSubscriptions(userTelegramId?: string): SubscriptionRecord[] {
    if (userTelegramId) {
      return this.db
        .prepare('SELECT * FROM subscriptions WHERE user_telegram_id = ? ORDER BY id DESC')
        .all(userTelegramId) as unknown as SubscriptionRecord[];
    }
    return this.db
      .prepare('SELECT * FROM subscriptions ORDER BY id DESC')
      .all() as unknown as SubscriptionRecord[];
  }

  getSubscription(id: number): SubscriptionRecord | undefined {
    return this.db
      .prepare('SELECT * FROM subscriptions WHERE id = ?')
      .get(id) as SubscriptionRecord | undefined;
  }

  createSubscriptionRequest(
    userTelegramId: string,
    userUsername: string,
    plan: SubscriptionPlanRecord
  ): SubscriptionRecord {
    const subCode = `SUB-${Math.random().toString(36).slice(2, 6).toUpperCase()}${Date.now()
      .toString()
      .slice(-2)}`;
    const res = this.db
      .prepare(
        `INSERT INTO subscriptions (sub_code, user_telegram_id, user_username, plan_id, plan_name, amount, status, reminded_before_expiry, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Pending', 0, ?)`
      )
      .run(
        subCode,
        userTelegramId,
        userUsername,
        plan.id,
        plan.name_id,
        plan.price,
        new Date().toISOString()
      );
    return this.getSubscription(Number(res.lastInsertRowid))!;
  }

  activateSubscription(subId: number): SubscriptionRecord | null {
    const sub = this.getSubscription(subId);
    if (!sub) return null;
    const plan = this.getSubscriptionPlan(sub.plan_id);
    const days = plan ? plan.duration_days : 30;
    const now = new Date();
    // If renewing an active subscription for the same user, extend from existing expiry if later than now
    const activeExisting = this.db
      .prepare(
        `SELECT expires_at FROM subscriptions WHERE user_telegram_id = ? AND status = 'Active' AND id != ? ORDER BY id DESC LIMIT 1`
      )
      .get(sub.user_telegram_id, subId) as { expires_at: string } | undefined;

    const baseTime =
      activeExisting && activeExisting.expires_at && new Date(activeExisting.expires_at) > now
        ? new Date(activeExisting.expires_at)
        : now;

    const expiresAt = new Date(baseTime.getTime() + days * 24 * 60 * 60 * 1000);

    this.db
      .prepare(
        `UPDATE subscriptions SET status = 'Active', starts_at = ?, expires_at = ?, reminded_before_expiry = 0 WHERE id = ?`
      )
      .run(now.toISOString(), expiresAt.toISOString(), subId);
    return this.getSubscription(subId)!;
  }

  rejectSubscription(subId: number): SubscriptionRecord | null {
    const sub = this.getSubscription(subId);
    if (!sub) return null;
    this.db.prepare(`UPDATE subscriptions SET status = 'Rejected' WHERE id = ?`).run(subId);
    return this.getSubscription(subId)!;
  }

  expireAndGetReminders(): { expired: SubscriptionRecord[]; expiringSoon: SubscriptionRecord[] } {
    const now = new Date();
    const soonThreshold = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString();
    const nowIso = now.toISOString();

    const expired = this.db
      .prepare(
        `SELECT * FROM subscriptions WHERE status = 'Active' AND expires_at IS NOT NULL AND expires_at <= ?`
      )
      .all(nowIso) as unknown as SubscriptionRecord[];

    if (expired.length > 0) {
      this.db
        .prepare(
          `UPDATE subscriptions SET status = 'Expired' WHERE status = 'Active' AND expires_at IS NOT NULL AND expires_at <= ?`
        )
        .run(nowIso);
    }

    const expiringSoon = this.db
      .prepare(
        `SELECT * FROM subscriptions WHERE status = 'Active' AND reminded_before_expiry = 0 AND expires_at IS NOT NULL AND expires_at > ? AND expires_at <= ?`
      )
      .all(nowIso, soonThreshold) as unknown as SubscriptionRecord[];

    for (const s of expiringSoon) {
      this.db
        .prepare(`UPDATE subscriptions SET reminded_before_expiry = 1 WHERE id = ?`)
        .run(s.id);
    }

    return { expired, expiringSoon };
  }

  // Clones (main DB)
  listClones(ownerTelegramId?: string): CloneRecord[] {
    if (ownerTelegramId) {
      return this.db
        .prepare('SELECT * FROM clones WHERE owner_telegram_id = ? ORDER BY id DESC')
        .all(ownerTelegramId) as unknown as CloneRecord[];
    }
    return this.db
      .prepare('SELECT * FROM clones ORDER BY id DESC')
      .all() as unknown as CloneRecord[];
  }

  getClone(id: number): CloneRecord | undefined {
    return this.db.prepare('SELECT * FROM clones WHERE id = ?').get(id) as CloneRecord | undefined;
  }

  createCloneRequest(params: {
    ownerTelegramId: string;
    ownerUsername: string;
    botUsername: string;
    encryptedToken: string;
    maskedToken: string;
    price: number;
  }): CloneRecord {
    const cloneCode = `CLN-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const dbPath = path.resolve(process.cwd(), 'data', 'clones', `${cloneCode.toLowerCase()}.db`);
    const res = this.db
      .prepare(
        `INSERT INTO clones (clone_code, owner_telegram_id, owner_username, bot_username, bot_token_encrypted, token_masked, price, status, db_path, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)`
      )
      .run(
        cloneCode,
        params.ownerTelegramId,
        params.ownerUsername,
        params.botUsername,
        params.encryptedToken,
        params.maskedToken,
        params.price,
        dbPath,
        new Date().toISOString()
      );
    return this.getClone(Number(res.lastInsertRowid))!;
  }

  updateCloneStatus(id: number, status: CloneRecord['status']): CloneRecord | null {
    const clone = this.getClone(id);
    if (!clone) return null;
    const approvedAt = status === 'Active' ? new Date().toISOString() : clone.approved_at;
    this.db
      .prepare('UPDATE clones SET status = ?, approved_at = ? WHERE id = ?')
      .run(status, approvedAt, id);
    return this.getClone(id)!;
  }

  // Groups & Warns
  upsertGroup(chatId: string, title: string, type = 'supergroup'): GroupRecord {
    const existing = this.db
      .prepare('SELECT * FROM groups WHERE chat_id = ?')
      .get(chatId) as unknown as GroupRecord | undefined;
    if (existing) {
      this.db.prepare('UPDATE groups SET title = ?, type = ? WHERE chat_id = ?').run(title, type, chatId);
      return this.db.prepare('SELECT * FROM groups WHERE chat_id = ?').get(chatId) as unknown as GroupRecord;
    }
    this.db
      .prepare(
        `INSERT INTO groups (chat_id, title, type, welcome_enabled, goodbye_enabled, max_warns, joined_at)
         VALUES (?, ?, ?, 1, 1, 3, ?)`
      )
      .run(chatId, title, type, new Date().toISOString());
    return this.db.prepare('SELECT * FROM groups WHERE chat_id = ?').get(chatId) as unknown as GroupRecord;
  }

  listGroups(): GroupRecord[] {
    return this.db
      .prepare('SELECT * FROM groups ORDER BY joined_at DESC')
      .all() as unknown as GroupRecord[];
  }

  getGroup(chatId: string): GroupRecord | undefined {
    return this.db
      .prepare('SELECT * FROM groups WHERE chat_id = ?')
      .get(chatId) as unknown as GroupRecord | undefined;
  }

  deleteGroup(chatId: string) {
    this.db.prepare('DELETE FROM groups WHERE chat_id = ?').run(chatId);
  }

  addGroupWarn(
    chatId: string,
    chatTitle: string,
    userTelegramId: string,
    userUsername: string,
    reason = 'Group rule violation'
  ): { warn: GroupWarnRecord; shouldKick: boolean; maxWarns: number } {
    const group = this.upsertGroup(chatId, chatTitle);
    const now = new Date().toISOString();
    const existing = this.db
      .prepare('SELECT * FROM group_warns WHERE chat_id = ? AND user_telegram_id = ?')
      .get(chatId, userTelegramId) as unknown as GroupWarnRecord | undefined;

    if (existing) {
      const nextCount = existing.warn_count + 1;
      this.db
        .prepare(
          `UPDATE group_warns SET warn_count = ?, last_reason = ?, user_username = ?, chat_title = ?, updated_at = ?
           WHERE chat_id = ? AND user_telegram_id = ?`
        )
        .run(nextCount, reason, userUsername, chatTitle, now, chatId, userTelegramId);
      const updated = this.db
        .prepare('SELECT * FROM group_warns WHERE chat_id = ? AND user_telegram_id = ?')
        .get(chatId, userTelegramId) as unknown as GroupWarnRecord;
      return { warn: updated, shouldKick: nextCount >= group.max_warns, maxWarns: group.max_warns };
    }

    this.db
      .prepare(
        `INSERT INTO group_warns (chat_id, chat_title, user_telegram_id, user_username, warn_count, last_reason, updated_at)
         VALUES (?, ?, ?, ?, 1, ?, ?)`
      )
      .run(chatId, chatTitle, userTelegramId, userUsername, reason, now);
    const created = this.db
      .prepare('SELECT * FROM group_warns WHERE chat_id = ? AND user_telegram_id = ?')
      .get(chatId, userTelegramId) as unknown as GroupWarnRecord;
    return { warn: created, shouldKick: 1 >= group.max_warns, maxWarns: group.max_warns };
  }

  resetGroupWarn(chatId: string, userTelegramId: string) {
    this.db
      .prepare(
        `UPDATE group_warns SET warn_count = 0, last_reason = 'Reset by moderator', updated_at = ?
         WHERE chat_id = ? AND user_telegram_id = ?`
      )
      .run(new Date().toISOString(), chatId, userTelegramId);
  }

  listGroupWarns(chatId?: string): GroupWarnRecord[] {
    if (chatId) {
      return this.db
        .prepare('SELECT * FROM group_warns WHERE chat_id = ? ORDER BY updated_at DESC')
        .all(chatId) as unknown as GroupWarnRecord[];
    }
    return this.db
      .prepare('SELECT * FROM group_warns ORDER BY updated_at DESC')
      .all() as unknown as GroupWarnRecord[];
  }

  // Broadcasts & Analytics
  recordBroadcast(productId: number, productName: string, targetChatId: string, status: string) {
    this.db
      .prepare(
        `INSERT INTO broadcast_logs (product_id, product_name, target_chat_id, status, sent_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(productId, productName, targetChatId, status, new Date().toISOString());
    this.setSetting('last_broadcast_at', new Date().toISOString());
  }

  listBroadcastLogs(): BroadcastLogRecord[] {
    return this.db
      .prepare('SELECT * FROM broadcast_logs ORDER BY id DESC LIMIT 30')
      .all() as unknown as BroadcastLogRecord[];
  }

  getTransactionReport() {
    const orderStats = this.db
      .prepare(
        `SELECT
           COUNT(*) as total_orders,
           SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_orders,
           SUM(CASE WHEN status = 'awaiting_verification' THEN 1 ELSE 0 END) as pending_verification,
           SUM(CASE WHEN status = 'completed' THEN total_amount ELSE 0 END) as product_revenue
         FROM orders`
      )
      .get() as {
      total_orders: number;
      completed_orders: number;
      pending_verification: number;
      product_revenue: number | null;
    };

    const subStats = this.db
      .prepare(
        `SELECT
           COUNT(*) as total_subs,
           SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as active_subs,
           SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) as pending_subs,
           SUM(CASE WHEN status IN ('Active', 'Expired') THEN amount ELSE 0 END) as sub_revenue
         FROM subscriptions`
      )
      .get() as {
      total_subs: number;
      active_subs: number;
      pending_subs: number;
      sub_revenue: number | null;
    };

    const cloneStats = this.db
      .prepare(
        `SELECT
           COUNT(*) as total_clones,
           SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as active_clones,
           SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) as pending_clones,
           SUM(CASE WHEN status IN ('Active', 'Disabled') THEN price ELSE 0 END) as clone_revenue
         FROM clones`
      )
      .get() as {
      total_clones: number;
      active_clones: number;
      pending_clones: number;
      clone_revenue: number | null;
    };

    const customerCount = (
      this.db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }
    ).c;

    const productRevenue = Number(orderStats.product_revenue || 0);
    const subRevenue = Number(subStats.sub_revenue || 0);
    const cloneRevenue = Number(cloneStats.clone_revenue || 0);

    return {
      totalRevenue: productRevenue + subRevenue + cloneRevenue,
      productRevenue,
      subRevenue,
      cloneRevenue,
      totalOrders: Number(orderStats.total_orders || 0),
      completedOrders: Number(orderStats.completed_orders || 0),
      pendingVerification: Number(orderStats.pending_verification || 0),
      activeSubscriptions: Number(subStats.active_subs || 0),
      pendingSubscriptions: Number(subStats.pending_subs || 0),
      activeClones: Number(cloneStats.active_clones || 0),
      pendingClones: Number(cloneStats.pending_clones || 0),
      totalCustomers: customerCount,
    };
  }
}

const mainDbPath = path.resolve(process.cwd(), 'data', 'yuestbot.db');
export const mainDb = new StoreDatabase(mainDbPath, false);

const cloneDbCache = new Map<string, StoreDatabase>();

export function getCloneDb(dbPath: string): StoreDatabase {
  let instance = cloneDbCache.get(dbPath);
  if (!instance) {
    instance = new StoreDatabase(dbPath, true);
    cloneDbCache.set(dbPath, instance);
  }
  return instance;
}
