export type Lang = 'id' | 'en';

export interface Translations {
  welcomeTitle: string;
  welcomeBody: string;
  btnShop: string;
  btnOrders: string;
  btnProfile: string;
  btnLanguage: string;
  btnClone: string;
  btnSubs: string;
  btnContact: string;
  btnHelp: string;
  btnBackMenu: string;
  btnBack: string;
  shopTitle: string;
  shopChooseCategory: string;
  shopEmpty: string;
  categoryProductsTitle: string;
  outOfStock: string;
  inStock: string;
  priceLabel: string;
  stockLabel: string;
  btnBuyNow: string;
  qrisTitle: string;
  qrisInstructions: string;
  btnConfirmPaid: string;
  btnCancelOrder: string;
  orderSubmittedToast: string;
  orderAwaitingCaption: string;
  orderDeliveredTitle: string;
  orderThankYou: string;
  ordersTitle: string;
  ordersEmpty: string;
  profileTitle: string;
  languageTitle: string;
  languageChoose: string;
  languageUpdated: string;
  subsTitle: string;
  subsDesc: string;
  subsMyStatus: string;
  subsRenewBtn: string;
  cloneTitle: string;
  cloneDesc: string;
  cloneRequestBtn: string;
  clonePromptToken: string;
  cloneInvalidToken: string;
  cloneCreatedQris: string;
  cloneMyList: string;
  contactTitle: string;
  contactBody: string;
  helpTitle: string;
  helpBody: string;
  helpAdminNote: string;
  groupWelcomeDefault: string;
  groupGoodbyeDefault: string;
  groupModTitle: string;
  btnWarn: string;
  btnKick: string;
  btnResetWarn: string;
  broadcastTag: string;
}

export const I18N: Record<Lang, Translations> = {
  id: {
    welcomeTitle: '🌸 Selamat Datang di YueStBot · YuStoreBot',
    welcomeBody:
      'Butik digital estetik dengan pengiriman otomatis & pembayaran QRIS instan.\nPilih menu di bawah untuk mulai berbelanja atau mengelola layanan VIP.',
    btnShop: '🛍️ Shop / Products',
    btnOrders: '📦 My Orders',
    btnProfile: '👤 My Profile',
    btnLanguage: '🌐 Language',
    btnClone: '🤖 Clone Bot VIP',
    btnSubs: '💎 Langganan Bot',
    btnContact: '💬 Contact Admin',
    btnHelp: '❓ Bantuan',
    btnBackMenu: '🏠 Menu Utama',
    btnBack: '⬅️ Kembali',
    shopTitle: '🛍️ Katalog Kategori Produk',
    shopChooseCategory: 'Pilih kategori digital di bawah ini untuk melihat stok & harga terbaru:',
    shopEmpty: 'Belum ada produk tersedia di kategori ini.',
    categoryProductsTitle: '✨ Daftar Produk',
    outOfStock: 'Stok Habis',
    inStock: 'Tersedia',
    priceLabel: 'Harga',
    stockLabel: 'Stok',
    btnBuyNow: '💳 Beli via QRIS',
    qrisTitle: '💠 Pembayaran QRIS Resmi',
    qrisInstructions:
      'Silakan pindai kode QRIS di atas sesuai nominal tepat.\nSetelah transfer selesai, tekan tombol konfirmasi di bawah agar pesanan diverifikasi admin @yumee_yue sebelum diproses.',
    btnConfirmPaid: '✅ Saya Sudah Bayar',
    btnCancelOrder: '✖️ Batalkan',
    orderSubmittedToast: 'Bukti pembayaran dikirim ke @yumee_yue untuk verifikasi.',
    orderAwaitingCaption:
      '⏳ Pembayaran sedang diverifikasi oleh admin @yumee_yue.\nProduk digital akan dikirim otomatis segera setelah disetujui.',
    orderDeliveredTitle: '🎉 Pesanan Berhasil & Produk Terkirim!',
    orderThankYou:
      '🌸 Terima kasih telah berbelanja di YueStBot!\nSemoga produk digital Anda bermanfaat. Simpan detail akses di atas dengan aman.',
    ordersTitle: '📦 Riwayat Pesanan Saya',
    ordersEmpty: 'Anda belum memiliki pesanan. Yuk jelajahi katalog produk kami!',
    profileTitle: '👤 Profil Pelanggan',
    languageTitle: '🌐 Pengaturan Bahasa',
    languageChoose: 'Pilih bahasa tampilan bot yang Anda inginkan:',
    languageUpdated: 'Bahasa berhasil diubah ke Bahasa Indonesia 🇮🇩',
    subsTitle: '💎 Paket Langganan Bot VIP',
    subsDesc:
      'Aktifkan langganan bot untuk menikmati fitur premium, prioritas layanan, dan pengingat perpanjangan otomatis sebelum masa aktif berakhir.',
    subsMyStatus: 'Status Langganan Anda',
    subsRenewBtn: '🔄 Perpanjang Langganan',
    cloneTitle: '🤖 Layanan Clone Bot VIP',
    cloneDesc:
      'Miliki toko Telegram Anda sendiri dengan sistem & database terisolasi penuh!\nCukup siapkan token dari @BotFather, bayar via QRIS, dan tunggu aktivasi admin @yumee_yue.',
    cloneRequestBtn: '✨ Ajukan Clone Bot Baru',
    clonePromptToken:
      '🔐 Silakan kirimkan Token Bot dari @BotFather.\nToken Anda disimpan terenkripsi dan tidak akan ditampilkan kepada pengguna lain.',
    cloneInvalidToken:
      'Format token tidak valid. Pastikan format seperti 123456789:ABCdefGHIjklMNOpqrsTUVwxyz.',
    cloneCreatedQris:
      '🤖 Permintaan Clone Bot dicatat!\nSelesaikan pembayaran QRIS di bawah ini agar admin @yumee_yue dapat mengaktifkan instance bot Anda.',
    cloneMyList: 'Daftar Clone Bot Anda',
    contactTitle: '💬 Hubungi Admin Utama',
    contactBody:
      'Butuh bantuan pesanan, verifikasi QRIS, atau konsultasi Clone Bot VIP?\nHubungi admin resmi kami secara langsung melalui tombol di bawah.',
    helpTitle: '❓ Pusat Bantuan & Daftar Fitur YueStBot',
    helpBody:
      'Berikut semua fitur bot yang dapat Anda gunakan melalui tombol:\n\n' +
      '🛍️ Shop / Products — Jelajahi kategori, lihat foto/GIF, harga, deskripsi & stok lalu beli lewat tombol.\n' +
      '💳 Pembayaran QRIS — Scan kode QRIS, konfirmasi bayar, lalu produk digital dikirim otomatis setelah verifikasi admin.\n' +
      '📦 My Orders — Pantau status pesanan dan buka kembali detail produk yang sudah terkirim.\n' +
      '👤 My Profile — Cek statistik belanja, status langganan VIP, dan daftar Clone Bot Anda.\n' +
      '🌐 Language — Ubah bahasa tampilan bot antara Bahasa Indonesia & Inggris kapan saja.\n' +
      '💎 Langganan Bot — Pilih paket VIP via QRIS dengan pengingat masa aktif & perpanjangan mudah.\n' +
      '🤖 Clone Bot VIP — Ajukan bot toko Telegram Anda sendiri menggunakan token @BotFather dengan database terisolasi.\n' +
      '🛡️ Fitur Grup — Welcome & goodbye bergambar/GIF otomatis serta moderasi Warn / Kick berbasis tombol (/groupmenu).\n' +
      '💬 Contact Admin — Hubungi admin resmi @yumee_yue secara langsung.',
    helpAdminNote:
      '👑 Fitur Khusus Admin (@yumee_yue):\n' +
      '• 🛡️ Panel Admin (/admin) — Tambah/edit/hapus produk, foto/GIF, harga, stok, deskripsi, QRIS, bahasa & pelanggan langsung di bot.\n' +
      '• 📢 Siaran Produk — Jadwal otomatis (2/4/6/8 jam) atau manual ke grup & channel tujuan dengan teks dan GIF kustom.',
    groupWelcomeDefault: '🌸 Selamat datang {user} di {group}!\nSemoga nyaman dan selalu patuhi aturan grup ya.',
    groupGoodbyeDefault: '🌷 Sampai jumpa {user}, terima kasih pernah menjadi bagian dari {group}.',
    groupModTitle: '🛡️ Panel Moderasi Grup',
    btnWarn: '⚠️ Warn Pengguna',
    btnKick: '🚫 Kick Pengguna',
    btnResetWarn: '♻️ Reset Warn',
    broadcastTag: '📢 Penawaran Spesial YueStBot',
  },
  en: {
    welcomeTitle: '🌸 Welcome to YueStBot · YuStoreBot',
    welcomeBody:
      'Aesthetic digital storefront with automated fulfillment & instant QRIS checkout.\nUse the inline buttons below to browse products or manage VIP services.',
    btnShop: '🛍️ Shop / Products',
    btnOrders: '📦 My Orders',
    btnProfile: '👤 My Profile',
    btnLanguage: '🌐 Language',
    btnClone: '🤖 Clone Bot VIP',
    btnSubs: '💎 Bot Subscription',
    btnContact: '💬 Contact Admin',
    btnHelp: '❓ Help',
    btnBackMenu: '🏠 Main Menu',
    btnBack: '⬅️ Back',
    shopTitle: '🛍️ Product Categories',
    shopChooseCategory: 'Select a digital category below to inspect stock and pricing:',
    shopEmpty: 'No products are currently available in this category.',
    categoryProductsTitle: '✨ Product Catalog',
    outOfStock: 'Out of Stock',
    inStock: 'In Stock',
    priceLabel: 'Price',
    stockLabel: 'Stock',
    btnBuyNow: '💳 Buy via QRIS',
    qrisTitle: '💠 Official QRIS Checkout',
    qrisInstructions:
      'Scan the QRIS code above for the exact total.\nOnce paid, press the confirmation button below so @yumee_yue can verify your payment before fulfillment.',
    btnConfirmPaid: '✅ I Have Paid',
    btnCancelOrder: '✖️ Cancel',
    orderSubmittedToast: 'Payment confirmation sent to @yumee_yue for verification.',
    orderAwaitingCaption:
      '⏳ Payment is awaiting verification by @yumee_yue.\nYour digital product will be delivered automatically once approved.',
    orderDeliveredTitle: '🎉 Order Verified & Delivered!',
    orderThankYou:
      '🌸 Thank you for shopping with YueStBot!\nKeep your delivered credentials safely stored.',
    ordersTitle: '📦 My Order History',
    ordersEmpty: 'You have no orders yet. Explore our shop to make your first purchase!',
    profileTitle: '👤 Customer Profile',
    languageTitle: '🌐 Language Settings',
    languageChoose: 'Choose your preferred bot interface language:',
    languageUpdated: 'Language updated to English 🇬🇧',
    subsTitle: '💎 VIP Bot Subscription Plans',
    subsDesc:
      'Activate a bot subscription for priority access, automated expiry reminders, and seamless renewals via QRIS.',
    subsMyStatus: 'Your Subscription Status',
    subsRenewBtn: '🔄 Renew Subscription',
    cloneTitle: '🤖 Clone Bot VIP Service',
    cloneDesc:
      'Launch your own isolated Telegram store bot with a dedicated SQLite database and independent settings!\nPrepare your @BotFather token, pay via QRIS, and await @yumee_yue approval.',
    cloneRequestBtn: '✨ Request New Clone Bot',
    clonePromptToken:
      '🔐 Please send your Bot Token from @BotFather.\nYour token is encrypted on the server and never exposed to other users.',
    cloneInvalidToken:
      'Invalid bot token format. Expected format like 123456789:ABCdefGHIjklMNOpqrsTUVwxyz.',
    cloneCreatedQris:
      '🤖 Clone Bot request recorded!\nComplete the QRIS payment below so @yumee_yue can verify and boot your isolated bot instance.',
    cloneMyList: 'Your Clone Bots',
    contactTitle: '💬 Contact Primary Admin',
    contactBody:
      'Need order support, QRIS verification, or VIP Clone Bot assistance?\nReach our official admin directly using the button below.',
    helpTitle: '❓ YueStBot Help & Feature Guide',
    helpBody:
      'Explore all bot features accessible directly via inline buttons:\n\n' +
      '🛍️ Shop / Products — Browse categories, inspect photos/GIFs, descriptions, pricing & stock, and order with one tap.\n' +
      '💳 QRIS Checkout — Pay via QRIS, confirm payment, and receive digital items automatically after admin verification.\n' +
      '📦 My Orders — Track payment status and revisit delivered digital goods anytime.\n' +
      '👤 My Profile — View total orders, spending summary, VIP subscription status, and active Clone Bots.\n' +
      '🌐 Language — Switch the bot interface seamlessly between Indonesian & English.\n' +
      '💎 Bot Subscription — Subscribe to VIP tiers via QRIS with expiry reminders and one-tap renewals.\n' +
      '🤖 Clone Bot VIP — Launch your own isolated store bot using a @BotFather token.\n' +
      '🛡️ Group Features — Automatic welcome/goodbye media and button-driven Warn / Kick moderation (/groupmenu).\n' +
      '💬 Contact Admin — Message the primary admin @yumee_yue directly.',
    helpAdminNote:
      '👑 Admin Features (@yumee_yue):\n' +
      '• 🛡️ Admin Panel (/admin) — Manage products, photos/GIFs, pricing, stock, QRIS settings, language & customers inside the bot.\n' +
      '• 📢 Auto Broadcast — Send scheduled (2/4/6/8h) or instant product promos to target groups & channels with custom copy and GIFs.',
    groupWelcomeDefault: '🌸 Welcome {user} to {group}!\nGlad to have you here—please enjoy your stay.',
    groupGoodbyeDefault: '🌷 Goodbye {user}, thank you for being part of {group}.',
    groupModTitle: '🛡️ Group Moderation Panel',
    btnWarn: '⚠️ Warn User',
    btnKick: '🚫 Kick User',
    btnResetWarn: '♻️ Reset Warns',
    broadcastTag: '📢 YueStBot Featured Drop',
  },
};

export function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}
