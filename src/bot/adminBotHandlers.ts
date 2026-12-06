import { DEFAULT_IMAGES, StoreDatabase } from '../db/database.ts';
import { BotActor, BotView, InlineButton } from './engine.ts';
import { formatRupiah } from './i18n.ts';
import { buildBroadcastPayload } from './broadcastBuilder.ts';

export type AwaitingInputType =
  | 'clone_token'
  | 'payment_note'
  | 'admin_text'
  | 'photo_or_url'
  | null;

const SETTING_META: Record<string, { label: string; isImage: boolean; isNumber?: boolean }> = {
  bot_name: { label: 'Nama Tampilan Bot', isImage: false },
  seller_username: { label: 'Username Penjual (tanpa @)', isImage: false },
  qris_payload: { label: 'Payload / Kode String QRIS', isImage: false },
  qris_image_url: { label: 'Gambar QRIS Pembayaran', isImage: true },
  clone_price: { label: 'Biaya Clone Bot VIP (angka IDR)', isImage: false, isNumber: true },
  welcome_caption_id: { label: 'Teks Sambutan /start (Indonesia)', isImage: false },
  welcome_caption_en: { label: 'Teks Sambutan /start (English)', isImage: false },
  welcome_image: { label: 'Gambar Awal /start (Menu Utama)', isImage: true },
  shop_image: { label: 'Gambar Menu Shop / Kategori', isImage: true },
  orders_image: { label: 'Gambar Menu My Orders', isImage: true },
  profile_image: { label: 'Gambar Menu My Profile', isImage: true },
  language_image: { label: 'Gambar Menu Bahasa', isImage: true },
  vip_image: { label: 'Gambar Langganan VIP & Clone Bot', isImage: true },
  contact_image: { label: 'Gambar Contact Admin', isImage: true },
  group_welcome_image: { label: 'Gambar Welcome Grup', isImage: true },
  group_goodbye_image: { label: 'Gambar Goodbye Grup', isImage: true },
  broadcast_header_text: { label: 'Header / Judul Atas Siaran', isImage: false },
  broadcast_custom_title: { label: 'Judul Promo / Produk Siaran', isImage: false },
  broadcast_custom_description: { label: 'Teks Deskripsi / Isi Pesan Siaran', isImage: false },
  broadcast_button_text: { label: 'Teks Tombol Beli Siaran', isImage: false },
  broadcast_custom_image: { label: 'Gambar / GIF Khusus Siaran', isImage: true },
};

export function renderAdminPanel(db: StoreDatabase, toast?: string): BotView {
  const report = db.getTransactionReport();
  const lang = db.getSetting('default_language', 'id').toUpperCase();
  const bcast = db.getSetting('broadcast_interval_hours', '0');

  return {
    imageUrl: db.getSetting('welcome_image', DEFAULT_IMAGES.welcome),
    caption:
      `🛡️ Panel Admin In-Bot (@${db.getSetting('admin_username', 'yumee_yue')})\n\n` +
      `💰 Total Pendapatan: ${formatRupiah(report.totalRevenue)}\n` +
      `📦 Pesanan Menunggu Verifikasi: ${report.pendingVerification}\n` +
      `💎 Langganan Pending: ${report.pendingSubscriptions} · Clone Pending: ${report.pendingClones}\n` +
      `🌐 Bahasa Default: ${lang} · Siaran: ${bcast === '0' ? 'Mati' : `${bcast} Jam`}\n\n` +
      `Pilih menu di bawah untuk mengatur produk, harga, deskripsi, gambar, pembayaran, atau bahasa langsung dari bot:`,
    buttons: [
      [
        { text: '🛍️ Kelola Produk', callback_data: 'admin:products' },
        { text: '📂 Kategori', callback_data: 'admin:cats' },
      ],
      [
        { text: `🧾 Pesanan (${report.pendingVerification})`, callback_data: 'admin:orders' },
        { text: '💳 Pembayaran QRIS', callback_data: 'admin:payment' },
      ],
      [
        { text: '🖼️ Gambar & Bahasa', callback_data: 'admin:media' },
        { text: '📢 Siaran Produk', callback_data: 'admin:broadcast' },
      ],
      [
        { text: '💎 Langganan VIP', callback_data: 'admin:subs' },
        { text: '🤖 Clone Bot VIP', callback_data: 'admin:clones' },
      ],
      [
        { text: '👥 Pelanggan', callback_data: 'admin:customers' },
        { text: '📊 Laporan', callback_data: 'admin:report' },
      ],
      [{ text: '🏠 Menu Utama', callback_data: 'menu:home' }],
    ],
    toast,
    awaitingInput: null,
  };
}

export function renderProductEditor(db: StoreDatabase, prodId: number, toast?: string): BotView {
  const p = db.getProduct(prodId);
  if (!p) return renderAdminPanel(db, 'Produk tidak ditemukan');
  const deliveryCount = p.delivery_items
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean).length;

  return {
    imageUrl: p.image_url || DEFAULT_IMAGES.shop,
    caption:
      `🛠️ Edit Produk #${p.id}\n\n` +
      `🏷️ Nama: ${p.name_id}\n` +
      `📝 Deskripsi: ${p.description_id}\n` +
      `💰 Harga: ${formatRupiah(p.price)}\n` +
      `📦 Stok: ${p.stock} (Item Auto-Kirim: ${deliveryCount})`,
    buttons: [
      [
        { text: '✏️ Edit Nama', callback_data: `admin:edit_prod:name:${p.id}` },
        { text: '📝 Edit Deskripsi', callback_data: `admin:edit_prod:desc:${p.id}` },
      ],
      [
        { text: '💰 Edit Harga', callback_data: `admin:edit_prod:price:${p.id}` },
        { text: '📦 Edit Stok', callback_data: `admin:edit_prod:stock:${p.id}` },
      ],
      [
        { text: '🖼️ Ganti Foto Produk', callback_data: `admin:edit_prod:photo:${p.id}` },
        { text: '🔑 Stok Pengiriman', callback_data: `admin:edit_prod:delivery:${p.id}` },
      ],
      [
        { text: '🗑️ Hapus Produk', callback_data: `admin:del_prod:${p.id}` },
        { text: '⬅️ Daftar Produk', callback_data: 'admin:products' },
      ],
    ],
    toast,
    awaitingInput: null,
  };
}

export function handleAdminPanelCallback(
  db: StoreDatabase,
  actor: BotActor,
  data: string
): BotView | null {
  const parts = data.split(':');
  const action = parts[1];

  if (action === 'panel') {
    db.setUserSession(actor.telegramId, 'idle', {});
    return renderAdminPanel(db);
  }

  // PRODUCTS LIST
  if (action === 'products') {
    const products = db.listProducts(undefined, false);
    const buttons: InlineButton[][] = products.slice(0, 10).map((p) => [
      {
        text: `✏️ ${p.name_id} · ${formatRupiah(p.price)} (${p.stock})`,
        callback_data: `admin:prod:${p.id}`,
      },
    ]);
    buttons.push([{ text: '➕ Tambah Produk Baru', callback_data: 'admin:add_prod' }]);
    buttons.push([{ text: '⬅️ Panel Admin', callback_data: 'admin:panel' }]);
    return {
      imageUrl: db.getSetting('shop_image', DEFAULT_IMAGES.shop),
      caption: `🛍️ Kelola Produk (${products.length} total)\nPilih produk untuk mengubah nama, deskripsi, harga, stok, atau foto:`,
      buttons,
    };
  }

  if (action === 'prod') {
    return renderProductEditor(db, Number(parts[2]));
  }

  if (action === 'del_prod') {
    const prodId = Number(parts[2]);
    db.deleteProduct(prodId);
    return handleAdminPanelCallback(db, actor, 'admin:products');
  }

  if (action === 'add_prod') {
    const cats = db.listCategories(false);
    const buttons: InlineButton[][] = cats.map((c) => [
      { text: `📂 ${c.name_id}`, callback_data: `admin:add_prod_cat:${c.id}` },
    ]);
    buttons.push([{ text: '⬅️ Batal', callback_data: 'admin:products' }]);
    return {
      imageUrl: db.getSetting('shop_image', DEFAULT_IMAGES.shop),
      caption: '➕ Tambah Produk Baru\n\nLangkah 1/6: Pilih kategori untuk produk baru:',
      buttons,
    };
  }

  if (action === 'add_prod_cat') {
    const catId = String(parts[2] || '1');
    db.setUserSession(actor.telegramId, 'admin_add_prod_name', { category_id: catId });
    return {
      imageUrl: db.getSetting('shop_image', DEFAULT_IMAGES.shop),
      caption: '➕ Langkah 2/6: Kirimkan NAMA produk (contoh: Canva Pro 1 Tahun):',
      buttons: [[{ text: '✖️ Batal', callback_data: 'admin:products' }]],
      awaitingInput: 'admin_text',
    };
  }

  if (action === 'edit_prod') {
    const field = parts[2];
    const prodId = String(parts[3]);
    const isPhoto = field === 'photo';
    db.setUserSession(actor.telegramId, `admin_edit_prod_${field}`, { prodId });
    const prompts: Record<string, string> = {
      name: '✏️ Kirimkan NAMA produk yang baru:',
      desc: '📝 Kirimkan DESKRIPSI produk yang baru:',
      price: '💰 Kirimkan HARGA produk yang baru (angka saja, misal 35000):',
      stock: '📦 Kirimkan jumlah STOK baru (angka saja, misal 15):',
      photo: '🖼️ Kirimkan FOTO / GIF produk baru langsung di chat ini (atau tempel URL .jpg/.png/.gif):',
      delivery: '🔑 Kirimkan item pengiriman digital (pisahkan per baris jika lebih dari 1):',
    };
    return {
      imageUrl: db.getProduct(Number(prodId))?.image_url || DEFAULT_IMAGES.shop,
      caption: prompts[field] || 'Kirim nilai baru:',
      buttons: [[{ text: '✖️ Batal', callback_data: `admin:prod:${prodId}` }]],
      awaitingInput: isPhoto ? 'photo_or_url' : 'admin_text',
    };
  }

  // CATEGORIES
  if (action === 'cats') {
    const cats = db.listCategories(false);
    const buttons: InlineButton[][] = cats.map((c) => [
      { text: `🗑️ Hapus: ${c.name_id}`, callback_data: `admin:del_cat:${c.id}` },
    ]);
    buttons.push([{ text: '➕ Tambah Kategori Baru', callback_data: 'admin:add_cat' }]);
    buttons.push([{ text: '⬅️ Panel Admin', callback_data: 'admin:panel' }]);
    return {
      imageUrl: db.getSetting('shop_image', DEFAULT_IMAGES.shop),
      caption:
        `📂 Kelola Kategori (${cats.length})\n\n` +
        cats.map((c) => `• ${c.name_id} / ${c.name_en}`).join('\n'),
      buttons,
    };
  }

  if (action === 'add_cat') {
    db.setUserSession(actor.telegramId, 'admin_add_cat', {});
    return {
      imageUrl: db.getSetting('shop_image', DEFAULT_IMAGES.shop),
      caption: '➕ Kirimkan nama kategori baru:',
      buttons: [[{ text: '✖️ Batal', callback_data: 'admin:cats' }]],
      awaitingInput: 'admin_text',
    };
  }

  if (action === 'del_cat') {
    db.deleteCategory(Number(parts[2]));
    return handleAdminPanelCallback(db, actor, 'admin:cats');
  }

  // ORDERS
  if (action === 'orders') {
    const orders = db.listOrders().slice(0, 8);
    const buttons: InlineButton[][] = orders.map((o) => [
      {
        text: `${o.status === 'completed' ? '✅' : o.status === 'awaiting_verification' ? '⏳' : '💳'} ${o.order_code} · ${formatRupiah(o.total_amount)}`,
        callback_data: `admin:order_detail:${o.id}`,
      },
    ]);
    buttons.push([{ text: '⬅️ Panel Admin', callback_data: 'admin:panel' }]);
    return {
      imageUrl: db.getSetting('orders_image', DEFAULT_IMAGES.orders),
      caption:
        orders.length > 0
          ? `🧾 Daftar Pesanan Terbaru (${orders.length})\nPilih pesanan untuk verifikasi pembayaran QRIS:`
          : '🧾 Belum ada pesanan masuk.',
      buttons,
    };
  }

  if (action === 'order_detail') {
    const o = db.getOrder(Number(parts[2]));
    if (!o) return handleAdminPanelCallback(db, actor, 'admin:orders');
    const buttons: InlineButton[][] = [];
    if (o.status !== 'completed' && o.status !== 'rejected') {
      buttons.push([
        { text: '✅ Verifikasi & Kirim Otomatis', callback_data: `admin:verify_order:${o.id}` },
        { text: '❌ Tolak', callback_data: `admin:reject_order:${o.id}` },
      ]);
    }
    buttons.push([{ text: '⬅️ Daftar Pesanan', callback_data: 'admin:orders' }]);
    return {
      imageUrl: db.getSetting('orders_image', DEFAULT_IMAGES.orders),
      caption:
        `🧾 Detail Pesanan ${o.order_code}\n\n` +
        `👤 Pembeli: @${o.user_username || o.user_telegram_id}\n` +
        `🛍️ Produk: ${o.product_name}\n` +
        `💰 Total QRIS: ${formatRupiah(o.total_amount)}\n` +
        `📌 Status: ${o.status}`,
      buttons,
    };
  }

  // PAYMENT SETTINGS (QRIS & SELLER)
  if (action === 'payment') {
    const seller = db.getSetting('seller_username', 'yumee_yue');
    const clonePrice = Number(db.getSetting('clone_price', '75000'));
    const qrisPayload = db.getSetting('qris_payload', '');
    return {
      imageUrl: db.getSetting('qris_image_url', DEFAULT_IMAGES.qris),
      caption:
        `💳 Pengaturan Pembayaran QRIS & Penjual\n\n` +
        `👤 Username Penjual: @${seller}\n` +
        `🤖 Harga Clone VIP: ${formatRupiah(clonePrice)}\n` +
        `🔢 Payload QRIS: ${qrisPayload.slice(0, 36)}...`,
      buttons: [
        [
          { text: '🖼️ Ganti Foto QRIS', callback_data: 'admin:set_setting:qris_image_url' },
          { text: '🔢 Edit Payload QRIS', callback_data: 'admin:set_setting:qris_payload' },
        ],
        [
          { text: '👤 Ganti Username Penjual', callback_data: 'admin:set_setting:seller_username' },
          { text: '🤖 Edit Harga Clone', callback_data: 'admin:set_setting:clone_price' },
        ],
        [{ text: '⬅️ Panel Admin', callback_data: 'admin:panel' }],
      ],
    };
  }

  // MEDIA & LANGUAGE SETTINGS
  if (action === 'media') {
    const defLang = db.getSetting('default_language', 'id').toUpperCase();
    return {
      imageUrl: db.getSetting('welcome_image', DEFAULT_IMAGES.welcome),
      caption:
        `🖼️ Pengaturan Gambar & Bahasa Bot\n\n` +
        `🌐 Bahasa Default Saat Ini: ${defLang}\n` +
        `🏷️ Nama Bot: ${db.getSetting('bot_name', 'YueStBot')}\n\n` +
        `Pilih halaman di bawah untuk mengganti gambar (bisa langsung kirim foto di chat bot!) atau mengubah bahasa & teks:`,
      buttons: [
        [
          { text: `🇮🇩 Default ID ${defLang === 'ID' ? '✓' : ''}`, callback_data: 'admin:set_lang:id' },
          { text: `🇬🇧 Default EN ${defLang === 'EN' ? '✓' : ''}`, callback_data: 'admin:set_lang:en' },
        ],
        [
          { text: '🖼️ Gambar /start', callback_data: 'admin:set_setting:welcome_image' },
          { text: '🖼️ Gambar Shop', callback_data: 'admin:set_setting:shop_image' },
        ],
        [
          { text: '🖼️ Gambar Orders', callback_data: 'admin:set_setting:orders_image' },
          { text: '🖼️ Gambar VIP/Clone', callback_data: 'admin:set_setting:vip_image' },
        ],
        [
          { text: '🖼️ Welcome Grup', callback_data: 'admin:set_setting:group_welcome_image' },
          { text: '🖼️ Goodbye Grup', callback_data: 'admin:set_setting:group_goodbye_image' },
        ],
        [
          { text: '📝 Teks /start (ID)', callback_data: 'admin:set_setting:welcome_caption_id' },
          { text: '📝 Teks /start (EN)', callback_data: 'admin:set_setting:welcome_caption_en' },
        ],
        [
          { text: '🏷️ Ganti Nama Bot', callback_data: 'admin:set_setting:bot_name' },
          { text: '⬅️ Panel Admin', callback_data: 'admin:panel' },
        ],
      ],
    };
  }

  if (action === 'set_lang') {
    const nextLang = parts[2] === 'en' ? 'en' : 'id';
    db.setSetting('default_language', nextLang);
    db.db.prepare('UPDATE users SET language = ?').run(nextLang);
    return handleAdminPanelCallback(db, actor, 'admin:media');
  }

  if (action === 'set_setting') {
    const key = parts[2];
    const meta = SETTING_META[key];
    if (!meta) return renderAdminPanel(db);
    db.setUserSession(actor.telegramId, 'admin_set_setting', { key });
    const isBcast = key.startsWith('broadcast_');
    const cancelTarget = isBcast
      ? 'admin:broadcast'
      : key.includes('qris') || key === 'seller_username' || key === 'clone_price'
        ? 'admin:payment'
        : 'admin:media';
    const extraHint = isBcast
      ? key === 'broadcast_custom_description'
        ? '\n\n💡 Boleh tulis bebas, atau pakai variabel opsional: {name}, {price}, {stock}, {desc}, {seller}.\nKetik "reset" untuk kembali ke deskripsi asli produk.'
        : '\n\n💡 Ketik "reset" untuk kembali ke teks/media bawaan produk.'
      : '';
    return {
      imageUrl: meta.isImage
        ? db.getSetting(key, '') || db.getSetting('shop_image', DEFAULT_IMAGES.welcome)
        : db.getSetting('welcome_image', DEFAULT_IMAGES.welcome),
      caption: meta.isImage
        ? `🖼️ Mengubah: ${meta.label}\n\nSilakan kirim FOTO atau GIF baru langsung di chat bot ini, atau kirim URL gambar/GIF (https://...):${extraHint}`
        : `✏️ Mengubah: ${meta.label}\n\nSilakan ketik & kirim nilai baru:${extraHint}`,
      buttons: [
        [
          {
            text: '✖️ Batal',
            callback_data: cancelTarget,
          },
        ],
      ],
      awaitingInput: meta.isImage ? 'photo_or_url' : 'admin_text',
    };
  }

  // BROADCAST SETTINGS
  if (action === 'broadcast') {
    const current = db.getSetting('broadcast_interval_hours', '0');
    const targetId = db.getSetting('broadcast_target_chat_id', 'all');
    const groups = db.listGroups();
    const matchedGroup = groups.find((g) => g.chat_id === targetId);
    const targetLabel =
      targetId === 'all'
        ? `Semua Grup/Channel (${groups.length} terdaftar)`
        : matchedGroup
          ? `${matchedGroup.title} (${matchedGroup.chat_id})`
          : targetId;

    const bcastProdSetting = db.getSetting('broadcast_product_id', 'auto');
    const activeProducts = db.listProducts(undefined, true).filter((p) => p.stock > 0);
    const pickedProd =
      (bcastProdSetting !== 'auto'
        ? activeProducts.find((p) => String(p.id) === bcastProdSetting)
        : undefined) || activeProducts[0];
    const prodLabel =
      bcastProdSetting !== 'auto' && pickedProd
        ? pickedProd.name_id
        : 'Putar Otomatis Semua Produk';

    const preview = buildBroadcastPayload(db, pickedProd);

    return {
      imageUrl: preview.imageUrl,
      caption:
        `📢 Pengaturan Siaran Produk & Iklan\n\n` +
        `🎯 Tujuan: ${targetLabel}\n` +
        `🛍️ Produk: ${prodLabel}\n` +
        `⏱️ Interval: ${current === '0' ? 'Mati (Manual)' : `Setiap ${current} Jam`}\n\n` +
        `--- Pratinjau Pesan Siaran ---\n` +
        `${preview.caption}\n` +
        `🔘 Tombol: ${preview.buyButtonText}`,
      buttons: [
        [
          { text: '🎯 Pilih / Isi Grup & Channel', callback_data: 'admin:bcast_targets' },
          { text: '🛍️ Pilih Produk', callback_data: 'admin:bcast_products' },
        ],
        [
          { text: '📝 Edit Header Iklan', callback_data: 'admin:set_setting:broadcast_header_text' },
          { text: '🏷️ Edit Judul Promo', callback_data: 'admin:set_setting:broadcast_custom_title' },
        ],
        [
          { text: '📄 Edit Teks Deskripsi', callback_data: 'admin:set_setting:broadcast_custom_description' },
          { text: '🔘 Edit Teks Tombol', callback_data: 'admin:set_setting:broadcast_button_text' },
        ],
        [
          { text: '🖼️ Ganti Foto/GIF Iklan', callback_data: 'admin:set_setting:broadcast_custom_image' },
          { text: '♻️ Reset Teks Default', callback_data: 'admin:bcast_reset_copy' },
        ],
        [
          { text: `Matikan ${current === '0' ? '✓' : ''}`, callback_data: 'admin:bcast_int:0' },
          { text: `2 Jam ${current === '2' ? '✓' : ''}`, callback_data: 'admin:bcast_int:2' },
          { text: `4 Jam ${current === '4' ? '✓' : ''}`, callback_data: 'admin:bcast_int:4' },
        ],
        [
          { text: `6 Jam ${current === '6' ? '✓' : ''}`, callback_data: 'admin:bcast_int:6' },
          { text: `8 Jam ${current === '8' ? '✓' : ''}`, callback_data: 'admin:bcast_int:8' },
        ],
        [{ text: '📢 Kirim Siaran Sekarang', callback_data: 'admin:bcast_now' }],
        [{ text: '⬅️ Panel Admin', callback_data: 'admin:panel' }],
      ],
    };
  }

  if (action === 'bcast_reset_copy') {
    db.setSetting('broadcast_header_text', '');
    db.setSetting('broadcast_custom_title', '');
    db.setSetting('broadcast_custom_description', '');
    db.setSetting('broadcast_button_text', '');
    db.setSetting('broadcast_custom_image', '');
    const v = handleAdminPanelCallback(db, actor, 'admin:broadcast')!;
    v.toast = '♻️ Teks & media siaran dikembalikan ke default produk.';
    return v;
  }

  if (action === 'bcast_targets') {
    const groups = db.listGroups();
    const activeTarget = db.getSetting('broadcast_target_chat_id', 'all');
    const buttons: InlineButton[][] = [
      [
        {
          text: `${activeTarget === 'all' ? '✅ ' : '🌐 '}Semua Grup & Channel (${groups.length})`,
          callback_data: 'admin:bcast_set_target:all',
        },
      ],
    ];

    for (const g of groups.slice(0, 10)) {
      const icon = g.type === 'channel' ? '📣' : '💬';
      const isSelected = activeTarget === g.chat_id;
      buttons.push([
        {
          text: `${isSelected ? '✅ ' : `${icon} `}${g.title} (${g.chat_id})`,
          callback_data: `admin:bcast_set_target:${g.chat_id}`,
        },
        {
          text: '🗑️ Hapus',
          callback_data: `admin:bcast_del_target:${g.chat_id}`,
        },
      ]);
    }

    buttons.push([{ text: '➕ Tambah ID Grup / @Channel Baru', callback_data: 'admin:bcast_add_target' }]);
    buttons.push([{ text: '⬅️ Kembali ke Siaran', callback_data: 'admin:broadcast' }]);

    return {
      imageUrl: db.getSetting('group_welcome_image', DEFAULT_IMAGES.groupWelcome),
      caption:
        `🎯 Daftar Grup & Channel Tujuan Siaran\n\n` +
        `Klik salah satu tujuan untuk memilihnya, atau tekan "➕ Tambah ID Grup / @Channel Baru" untuk memasukkan username Channel (@namachannel) atau ID Grup (-100...).\n\n` +
        `💡 Info: Jika bot di-add sebagai Admin di grup/channel Telegram, otomatis muncul di sini.`,
      buttons,
    };
  }

  if (action === 'bcast_set_target') {
    const target = parts.slice(2).join(':') || 'all';
    db.setSetting('broadcast_target_chat_id', target);
    const v = handleAdminPanelCallback(db, actor, 'admin:broadcast')!;
    v.toast = target === 'all' ? '✅ Target: Semua Grup & Channel' : `✅ Target diatur: ${target}`;
    return v;
  }

  if (action === 'bcast_del_target') {
    const target = parts.slice(2).join(':');
    if (target) {
      db.deleteGroup(target);
      if (db.getSetting('broadcast_target_chat_id', 'all') === target) {
        db.setSetting('broadcast_target_chat_id', 'all');
      }
    }
    const v = handleAdminPanelCallback(db, actor, 'admin:bcast_targets')!;
    v.toast = '🗑️ Tujuan siaran dihapus';
    return v;
  }

  if (action === 'bcast_add_target') {
    db.setUserSession(actor.telegramId, 'admin_add_bcast_target', {});
    return {
      imageUrl: db.getSetting('group_welcome_image', DEFAULT_IMAGES.groupWelcome),
      caption:
        `➕ Tambah Grup atau Channel Tujuan\n\n` +
        `Silakan ketik & kirim ID Grup atau Username Channel Telegram:\n` +
        `• Channel publik: @namachannel\n` +
        `• Grup / Channel privat: -1001234567890\n` +
        `• Dengan label nama: -1001234567890 | Channel Promo VIP\n\n` +
        `⚠️ Pastikan bot sudah dijadikan Admin di grup/channel tujuan agar bisa mengirim siaran.`,
      buttons: [[{ text: '✖️ Batal', callback_data: 'admin:bcast_targets' }]],
      awaitingInput: 'admin_text',
    };
  }

  if (action === 'bcast_products') {
    const products = db.listProducts(undefined, true).filter((p) => p.stock > 0);
    const currentProd = db.getSetting('broadcast_product_id', 'auto');
    const buttons: InlineButton[][] = [
      [
        {
          text: `${currentProd === 'auto' ? '✅ ' : '🔄 '}Putar Otomatis Semua Produk`,
          callback_data: 'admin:bcast_set_prod:auto',
        },
      ],
      ...products.slice(0, 10).map((p) => [
        {
          text: `${currentProd === String(p.id) ? '✅ ' : '🛍️ '}${p.name_id} (${formatRupiah(p.price)})`,
          callback_data: `admin:bcast_set_prod:${p.id}`,
        },
      ]),
      [{ text: '⬅️ Kembali ke Siaran', callback_data: 'admin:broadcast' }],
    ];
    return {
      imageUrl: db.getSetting('shop_image', DEFAULT_IMAGES.shop),
      caption: `🛍️ Pilih Produk untuk Siaran/Iklan\n\nPilih satu produk tertentu atau biarkan bot memutar otomatis semua produk yang masih tersedia:`,
      buttons,
    };
  }

  if (action === 'bcast_set_prod') {
    const val = parts[2] || 'auto';
    db.setSetting('broadcast_product_id', val);
    const v = handleAdminPanelCallback(db, actor, 'admin:broadcast')!;
    v.toast = val === 'auto' ? '✅ Mode putar produk otomatis' : '✅ Produk siaran dipilih!';
    return v;
  }

  if (action === 'bcast_int') {
    const hrs = ['0', '2', '4', '6', '8'].includes(parts[2]) ? parts[2] : '0';
    db.setSetting('broadcast_interval_hours', hrs);
    return handleAdminPanelCallback(db, actor, 'admin:broadcast');
  }

  // SUBSCRIPTIONS
  if (action === 'subs') {
    const subs = db.listSubscriptions().slice(0, 6);
    const plans = db.listSubscriptionPlans(false);
    const buttons: InlineButton[][] = subs
      .filter((s) => s.status === 'Pending')
      .map((s) => [
        { text: `✅ Aktifkan ${s.sub_code}`, callback_data: `admin:verify_sub:${s.id}` },
        { text: `❌ Tolak`, callback_data: `admin:reject_sub:${s.id}` },
      ]);
    for (const pl of plans) {
      buttons.push([
        {
          text: `✏️ Ubah Harga ${pl.name_id} (${formatRupiah(pl.price)})`,
          callback_data: `admin:edit_plan_price:${pl.id}`,
        },
      ]);
    }
    buttons.push([{ text: '⬅️ Panel Admin', callback_data: 'admin:panel' }]);
    return {
      imageUrl: db.getSetting('vip_image', DEFAULT_IMAGES.vip),
      caption:
        `💎 Kelola Langganan Bot VIP\n\n` +
        (subs.length > 0
          ? subs.map((s) => `• ${s.sub_code} (@${s.user_username || s.user_telegram_id}) · ${s.status}`).join('\n')
          : 'Belum ada permintaan langganan.'),
      buttons,
    };
  }

  if (action === 'edit_plan_price') {
    const planId = String(parts[2]);
    db.setUserSession(actor.telegramId, 'admin_edit_plan_price', { planId });
    return {
      imageUrl: db.getSetting('vip_image', DEFAULT_IMAGES.vip),
      caption: '💰 Kirimkan harga paket langganan yang baru (angka saja):',
      buttons: [[{ text: '✖️ Batal', callback_data: 'admin:subs' }]],
      awaitingInput: 'admin_text',
    };
  }

  // CLONES
  if (action === 'clones') {
    const clones = db.listClones();
    const buttons: InlineButton[][] = clones.slice(0, 6).map((c) => {
      if (c.status === 'Active') {
        return [
          { text: `⏸️ Nonaktifkan ${c.clone_code} (@${c.bot_username})`, callback_data: `admin:disable_clone:${c.id}` },
        ];
      }
      return [
        { text: `✅ Setujui ${c.clone_code} (@${c.bot_username})`, callback_data: `admin:verify_clone:${c.id}` },
        { text: `❌ Tolak`, callback_data: `admin:reject_clone:${c.id}` },
      ];
    });
    buttons.push([{ text: '⬅️ Panel Admin', callback_data: 'admin:panel' }]);
    return {
      imageUrl: db.getSetting('vip_image', DEFAULT_IMAGES.vip),
      caption:
        `🤖 Kelola Clone Bot VIP (${clones.length})\n\n` +
        (clones.length > 0
          ? clones.map((c) => `• ${c.clone_code} (@${c.bot_username}) · ${c.status}`).join('\n')
          : 'Belum ada pengajuan Clone Bot.'),
      buttons,
    };
  }

  // CUSTOMERS
  if (action === 'customers') {
    const users = db.listUsers().slice(0, 8);
    const buttons: InlineButton[][] = users.map((u) => [
      {
        text: `${u.is_banned ? '🔓 Unban' : '🚫 Ban'} @${u.username || u.telegram_id} (${u.order_count} order)`,
        callback_data: `admin:toggle_ban:${u.telegram_id}`,
      },
    ]);
    buttons.push([{ text: '⬅️ Panel Admin', callback_data: 'admin:panel' }]);
    return {
      imageUrl: db.getSetting('profile_image', DEFAULT_IMAGES.profile),
      caption: `👥 Pelanggan Terdaftar (${users.length})\nKlik tombol untuk Ban/Unban pelanggan:`,
      buttons,
    };
  }

  if (action === 'toggle_ban') {
    const uid = parts[2];
    const target = db.getUser(uid);
    if (target) db.setUserBan(uid, !target.is_banned);
    return handleAdminPanelCallback(db, actor, 'admin:customers');
  }

  // REPORT
  if (action === 'report') {
    const r = db.getTransactionReport();
    return {
      imageUrl: db.getSetting('orders_image', DEFAULT_IMAGES.orders),
      caption:
        `📊 Laporan Transaksi YueStBot\n\n` +
        `💰 Total Pendapatan: ${formatRupiah(r.totalRevenue)}\n` +
        `🛍️ Penjualan Produk: ${formatRupiah(r.productRevenue)} (${r.completedOrders}/${r.totalOrders} selesai)\n` +
        `💎 Langganan VIP: ${formatRupiah(r.subRevenue)} (${r.activeSubscriptions} aktif)\n` +
        `🤖 Clone Bot VIP: ${formatRupiah(r.cloneRevenue)} (${r.activeClones} aktif)\n` +
        `👥 Total Pelanggan: ${r.totalCustomers}`,
      buttons: [[{ text: '⬅️ Panel Admin', callback_data: 'admin:panel' }]],
    };
  }

  return null;
}

export function handleAdminMediaOrText(
  db: StoreDatabase,
  actor: BotActor,
  state: string,
  payload: Record<string, string>,
  value: string,
  isImageUpload: boolean
): BotView | null {
  const trimmed = value.trim();

  if (state === 'admin_set_setting') {
    const key = payload.key;
    const meta = SETTING_META[key];
    if (!meta) return renderAdminPanel(db);

    const isBroadcastKey = key.startsWith('broadcast_');
    const isResetKeyword = isBroadcastKey && ['reset', 'default', 'hapus'].includes(trimmed.toLowerCase());

    if (isResetKeyword) {
      db.setSetting(key, '');
    } else if (meta.isNumber) {
      const num = Number(trimmed.replace(/[^\d]/g, ''));
      if (Number.isNaN(num) || num < 0) {
        return {
          imageUrl: db.getSetting('welcome_image', DEFAULT_IMAGES.welcome),
          caption: '❌ Masukkan angka yang valid.',
          buttons: [[{ text: '✖️ Batal', callback_data: 'admin:payment' }]],
          awaitingInput: 'admin_text',
        };
      }
      db.setSetting(key, String(num));
    } else if (meta.isImage) {
      const validImg =
        isImageUpload ||
        trimmed.startsWith('https://') ||
        trimmed.startsWith('http://') ||
        trimmed.startsWith('/src/') ||
        trimmed.startsWith('/uploads/') ||
        trimmed.startsWith('data:image/') ||
        trimmed.startsWith('data:video/mp4');
      if (!validImg) {
        return {
          imageUrl: db.getSetting('welcome_image', DEFAULT_IMAGES.welcome),
          caption: '❌ Kirim foto atau GIF langsung di chat Telegram, atau tempel URL gambar/GIF yang valid (https://...).',
          buttons: [[{ text: '✖️ Batal', callback_data: isBroadcastKey ? 'admin:broadcast' : 'admin:media' }]],
          awaitingInput: 'photo_or_url',
        };
      }
      db.setSetting(key, trimmed);
    } else {
      db.setSetting(key, key === 'seller_username' ? trimmed.replace(/^@/, '') : trimmed);
    }

    db.setUserSession(actor.telegramId, 'idle', {});
    const targetSection = isBroadcastKey
      ? 'admin:broadcast'
      : key.includes('qris') || key === 'seller_username' || key === 'clone_price'
        ? 'admin:payment'
        : 'admin:media';
    const nextView = handleAdminPanelCallback(db, actor, targetSection)!;
    nextView.toast = isResetKeyword ? `♻️ ${meta.label} dikembalikan ke default!` : `✅ ${meta.label} diperbarui!`;
    return nextView;
  }

  if (state.startsWith('admin_edit_prod_')) {
    const field = state.replace('admin_edit_prod_', '');
    const prodId = Number(payload.prodId);
    const prod = db.getProduct(prodId);
    if (!prod) return renderAdminPanel(db);

    if (field === 'name') {
      db.updateProduct(prodId, { name_id: trimmed, name_en: trimmed });
    } else if (field === 'desc') {
      db.updateProduct(prodId, { description_id: trimmed, description_en: trimmed });
    } else if (field === 'price') {
      const num = Number(trimmed.replace(/[^\d]/g, ''));
      if (Number.isNaN(num)) return renderProductEditor(db, prodId, 'Angka tidak valid');
      db.updateProduct(prodId, { price: num });
    } else if (field === 'stock') {
      const num = Number(trimmed.replace(/[^\d]/g, ''));
      if (Number.isNaN(num)) return renderProductEditor(db, prodId, 'Angka tidak valid');
      db.updateProduct(prodId, { stock: Math.max(0, num) });
    } else if (field === 'photo') {
      db.updateProduct(prodId, { image_url: trimmed });
    } else if (field === 'delivery') {
      const merged = [prod.delivery_items, trimmed].filter(Boolean).join('\n');
      db.updateProduct(prodId, { delivery_items: merged });
    }

    db.setUserSession(actor.telegramId, 'idle', {});
    return renderProductEditor(db, prodId, '✅ Produk berhasil diperbarui!');
  }

  if (state === 'admin_add_bcast_target') {
    const [rawId, rawTitle] = trimmed.split('|').map((s) => s.trim());
    const targetId = rawId.replace(/\s+/g, '');
    const isChannelHandle = /^@[a-zA-Z0-9_]{3,}$/.test(targetId);
    const isNumericChatId = /^-?\d{5,}$/.test(targetId);
    if (!isChannelHandle && !isNumericChatId) {
      return {
        imageUrl: db.getSetting('group_welcome_image', DEFAULT_IMAGES.groupWelcome),
        caption:
          `❌ Format tujuan tidak valid.\n\n` +
          `Gunakan @username_channel (misal @yuestore_id) atau ID angka Telegram (misal -1001234567890):`,
        buttons: [[{ text: '✖️ Batal', callback_data: 'admin:bcast_targets' }]],
        awaitingInput: 'admin_text',
      };
    }

    const type = isChannelHandle ? 'channel' : 'supergroup';
    const title = rawTitle || (isChannelHandle ? targetId : `Grup ${targetId}`);
    db.upsertGroup(targetId, title, type);
    db.setSetting('broadcast_target_chat_id', targetId);
    db.setUserSession(actor.telegramId, 'idle', {});
    const v = handleAdminPanelCallback(db, actor, 'admin:broadcast')!;
    v.toast = `✅ Tujuan siaran ditambahkan: ${title}`;
    return v;
  }

  if (state === 'admin_add_cat') {
    db.createCategory({
      name_id: trimmed,
      name_en: trimmed,
      description_id: '',
      description_en: '',
      image_url: DEFAULT_IMAGES.shop,
      sort_order: 10,
      is_active: 1,
    });
    db.setUserSession(actor.telegramId, 'idle', {});
    const v = handleAdminPanelCallback(db, actor, 'admin:cats')!;
    v.toast = '✅ Kategori ditambahkan!';
    return v;
  }

  if (state === 'admin_edit_plan_price') {
    const planId = Number(payload.planId);
    const num = Number(trimmed.replace(/[^\d]/g, ''));
    if (!Number.isNaN(num)) {
      db.updateSubscriptionPlan(planId, { price: num });
    }
    db.setUserSession(actor.telegramId, 'idle', {});
    const v = handleAdminPanelCallback(db, actor, 'admin:subs')!;
    v.toast = '✅ Harga paket diperbarui!';
    return v;
  }

  // Step-by-step Add Product Wizard
  if (state === 'admin_add_prod_name') {
    db.setUserSession(actor.telegramId, 'admin_add_prod_desc', { ...payload, name: trimmed });
    return {
      imageUrl: DEFAULT_IMAGES.shop,
      caption: '➕ Langkah 3/6: Kirimkan DESKRIPSI produk:',
      buttons: [[{ text: '✖️ Batal', callback_data: 'admin:products' }]],
      awaitingInput: 'admin_text',
    };
  }

  if (state === 'admin_add_prod_desc') {
    db.setUserSession(actor.telegramId, 'admin_add_prod_price', { ...payload, desc: trimmed });
    return {
      imageUrl: DEFAULT_IMAGES.shop,
      caption: '➕ Langkah 4/6: Kirimkan HARGA produk (angka saja, misal 25000):',
      buttons: [[{ text: '✖️ Batal', callback_data: 'admin:products' }]],
      awaitingInput: 'admin_text',
    };
  }

  if (state === 'admin_add_prod_price') {
    const num = Number(trimmed.replace(/[^\d]/g, '')) || 25000;
    db.setUserSession(actor.telegramId, 'admin_add_prod_stock', {
      ...payload,
      price: String(num),
    });
    return {
      imageUrl: DEFAULT_IMAGES.shop,
      caption: '➕ Langkah 5/6: Kirimkan jumlah STOK awal (angka saja, misal 10):',
      buttons: [[{ text: '✖️ Batal', callback_data: 'admin:products' }]],
      awaitingInput: 'admin_text',
    };
  }

  if (state === 'admin_add_prod_stock') {
    const stock = Number(trimmed.replace(/[^\d]/g, '')) || 1;
    db.setUserSession(actor.telegramId, 'admin_add_prod_photo', {
      ...payload,
      stock: String(stock),
    });
    return {
      imageUrl: DEFAULT_IMAGES.shop,
      caption: '➕ Langkah 6/6: Kirim FOTO atau GIF produk langsung di chat ini (atau ketik "skip" untuk foto default):',
      buttons: [[{ text: '✖️ Batal', callback_data: 'admin:products' }]],
      awaitingInput: 'photo_or_url',
    };
  }

  if (state === 'admin_add_prod_photo') {
    const imgUrl =
      trimmed.toLowerCase() === 'skip'
        ? DEFAULT_IMAGES.shop
        : trimmed;
    const created = db.createProduct({
      category_id: Number(payload.category_id || 1),
      name_id: payload.name || 'Produk Baru',
      name_en: payload.name || 'New Product',
      description_id: payload.desc || '',
      description_en: payload.desc || '',
      price: Number(payload.price || 25000),
      stock: Number(payload.stock || 1),
      image_url: imgUrl,
      delivery_items: '',
      is_active: 1,
    });
    db.setUserSession(actor.telegramId, 'idle', {});
    return renderProductEditor(db, created.id, '✅ Produk baru berhasil ditambahkan!');
  }

  return null;
}
