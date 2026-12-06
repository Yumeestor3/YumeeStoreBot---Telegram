import fs from 'node:fs';
import path from 'node:path';
import { Input, Markup, Telegraf } from 'telegraf';
import type { InputFile } from 'telegraf/types';
import { CloneRecord, DEFAULT_IMAGES, getCloneDb, mainDb, ProductRecord, StoreDatabase } from '../db/database.ts';
import { decryptBotToken } from '../utils/crypto.ts';
import { BotActor, BotEngine, BotNotification, BotView, InlineButton } from './engine.ts';
import { formatRupiah, I18N, Lang } from './i18n.ts';
import { buildBroadcastPayload } from './broadcastBuilder.ts';

function isAnimatedMediaUrl(imageUrl: string): boolean {
  if (!imageUrl) return false;
  const lower = imageUrl.trim().toLowerCase();
  if (lower.startsWith('data:image/gif') || lower.startsWith('data:video/mp4')) {
    return true;
  }
  const cleanPath = lower.split('?')[0].split('#')[0];
  return cleanPath.endsWith('.gif') || cleanPath.endsWith('.mp4');
}

function resolveTelegramMedia(imageUrl: string): { media: InputFile | string; isAnimation: boolean } {
  const isAnimation = isAnimatedMediaUrl(imageUrl);
  if (!imageUrl) {
    return {
      media: Input.fromLocalFile(path.resolve(process.cwd(), DEFAULT_IMAGES.welcome.replace(/^\//, ''))),
      isAnimation: false,
    };
  }
  if (imageUrl.startsWith('data:image/') || imageUrl.startsWith('data:video/')) {
    const [header, base64 = ''] = imageUrl.split(',');
    const extMatch = header.match(/data:(?:image|video)\/([a-zA-Z0-9+]+);/);
    const ext = extMatch ? extMatch[1].replace('jpeg', 'jpg') : isAnimation ? 'gif' : 'png';
    return {
      media: Input.fromBuffer(Buffer.from(base64, 'base64'), `media.${ext}`),
      isAnimation,
    };
  }
  if (imageUrl.startsWith('/uploads/')) {
    const uploadDir = path.resolve(process.cwd(), 'data', 'uploads');
    const resolved = path.resolve(uploadDir, path.basename(imageUrl));
    if (resolved.startsWith(uploadDir + path.sep) && fs.existsSync(resolved)) {
      return { media: Input.fromLocalFile(resolved), isAnimation };
    }
  }
  if (imageUrl.startsWith('/src/') || imageUrl.startsWith('src/')) {
    const localPath = path.resolve(process.cwd(), imageUrl.replace(/^\//, ''));
    if (fs.existsSync(localPath)) {
      return { media: Input.fromLocalFile(localPath), isAnimation };
    }
  }
  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
    return { media: imageUrl, isAnimation };
  }
  const fallback = path.resolve(process.cwd(), DEFAULT_IMAGES.welcome.replace(/^\//, ''));
  return { media: Input.fromLocalFile(fallback), isAnimation: false };
}

async function sendChatMedia(
  telegram: Telegraf['telegram'],
  chatId: string | number,
  imageUrl: string,
  extra: Record<string, any>
) {
  const { media, isAnimation } = resolveTelegramMedia(imageUrl);
  if (isAnimation) {
    await telegram.sendAnimation(chatId, media, extra);
    return;
  }
  try {
    await telegram.sendPhoto(chatId, media, extra);
  } catch (err) {
    // Fallback to sendAnimation if remote URL serves a GIF without a .gif extension
    if (typeof media === 'string' && media.startsWith('http')) {
      await telegram.sendAnimation(chatId, media, extra);
      return;
    }
    throw err;
  }
}

async function replyCtxMedia(ctx: any, imageUrl: string, extra: Record<string, any>) {
  const { media, isAnimation } = resolveTelegramMedia(imageUrl);
  if (isAnimation) {
    await ctx.replyWithAnimation(media, extra);
    return;
  }
  try {
    await ctx.replyWithPhoto(media, extra);
  } catch (err) {
    if (typeof media === 'string' && media.startsWith('http')) {
      await ctx.replyWithAnimation(media, extra);
      return;
    }
    throw err;
  }
}

function toTelegrafKeyboard(buttons: InlineButton[][]) {
  return Markup.inlineKeyboard(
    buttons.map((row) =>
      row.map((btn) =>
        btn.url ? Markup.button.url(btn.text, btn.url) : Markup.button.callback(btn.text, btn.callback_data || 'menu:home')
      )
    )
  );
}

export class TelegrafManager {
  private mainBot: Telegraf | null = null;
  private mainBotUsername: string = process.env.BOT_USERNAME || 'YueStBot';
  private cloneBots = new Map<number, { bot: Telegraf; db: StoreDatabase; username: string }>();
  private runtimeStatus = {
    mainRunning: false,
    mainUsername: process.env.BOT_USERNAME || 'YueStBot',
    mainError: '',
  };

  public getStatus() {
    return {
      ...this.runtimeStatus,
      activeCloneCount: this.cloneBots.size,
      activeCloneIds: Array.from(this.cloneBots.keys()),
    };
  }

  public async verifyTelegramToken(token: string): Promise<string | null> {
    try {
      const probe = new Telegraf(token);
      const me = await probe.telegram.getMe();
      return me.username || null;
    } catch {
      return null;
    }
  }

  private async dispatchNotifications(
    bot: Telegraf,
    db: StoreDatabase,
    notifications?: BotNotification[]
  ) {
    if (!notifications || notifications.length === 0) return;

    for (const note of notifications) {
      try {
        let targetId = note.telegramId || note.chatId;
        if (note.target === 'admin') {
          targetId =
            process.env.ADMIN_TELEGRAM_ID?.trim() ||
            db.getSetting('admin_telegram_id', '').trim();
        }
        if (!targetId) continue;

        await sendChatMedia(bot.telegram, targetId, note.imageUrl, {
          caption: note.caption,
          ...(note.buttons ? toTelegrafKeyboard(note.buttons) : {}),
        });
      } catch (err) {
        console.error('[YueStBot] Notification dispatch error:', err);
      }
    }
  }

  public async notifyBuyerAndSync(
    userTelegramId: string,
    imageUrl: string,
    caption: string,
    buttons?: InlineButton[][]
  ) {
    if (!this.mainBot) return;
    try {
      await sendChatMedia(this.mainBot.telegram, userTelegramId, imageUrl, {
        caption,
        ...(buttons ? toTelegrafKeyboard(buttons) : {}),
      });
    } catch (err) {
      console.error('[YueStBot] Direct user message failed:', err);
    }
  }

  public async sendBroadcast(
    db: StoreDatabase,
    product: ProductRecord,
    botOverride?: Telegraf,
    botUsernameOverride?: string
  ) {
    const bot = botOverride || this.mainBot;
    const groups = db.listGroups();
    const targetSetting = db.getSetting('broadcast_target_chat_id', 'all');
    const built = buildBroadcastPayload(db, product);
    const caption = built.caption;

    const cleanBotUser = (botUsernameOverride || this.mainBotUsername || '').replace(/^@/, '');

    const groupKeyboard = toTelegrafKeyboard([
      [{ text: built.buyButtonText, callback_data: `shop:prod:${product.id}` }],
      [{ text: built.shopButtonText, callback_data: 'menu:shop' }],
    ]);

    const channelKeyboard = cleanBotUser
      ? toTelegrafKeyboard([
          [{ text: built.buyButtonText, url: `https://t.me/${cleanBotUser}?start=prod_${product.id}` }],
          [{ text: built.shopButtonText, url: `https://t.me/${cleanBotUser}?start=shop` }],
        ])
      : groupKeyboard;

    const targetChats =
      targetSetting && targetSetting !== 'all'
        ? [targetSetting]
        : groups.map((g) => g.chat_id);

    if (targetChats.length === 0) {
      db.recordBroadcast(product.id, built.productName, 'none', 'skipped_no_groups');
      return;
    }

    for (const chatId of targetChats) {
      let status = 'recorded';
      const matched = groups.find((g) => g.chat_id === chatId);
      const isChannel = chatId.startsWith('@') || matched?.type === 'channel';
      if (bot) {
        try {
          await sendChatMedia(bot.telegram, chatId, built.imageUrl, {
            caption,
            ...(isChannel ? channelKeyboard : groupKeyboard),
          });
          status = 'sent_telegram';
        } catch {
          status = 'recorded_offline_group';
        }
      }
      db.recordBroadcast(product.id, built.productName, chatId, status);
    }
  }

  private wireBotHandlers(bot: Telegraf, db: StoreDatabase, isClone: boolean) {
    const engine = new BotEngine(db, isClone);

    const extractActor = (from: { id: number; username?: string; first_name?: string; last_name?: string }): BotActor => {
      const fullName = [from.first_name, from.last_name].filter(Boolean).join(' ') || 'User';
      const username = from.username || '';
      const adminHandle = db.getSetting('admin_username', 'yumee_yue').toLowerCase();
      if (username.toLowerCase() === adminHandle) {
        db.setSetting('admin_telegram_id', String(from.id));
      }
      return {
        telegramId: String(from.id),
        username,
        fullName,
      };
    };

    const sendView = async (ctx: any, view: BotView, editMode = false) => {
      const keyboard = toTelegrafKeyboard(view.buttons);

      if (editMode && ctx.callbackQuery?.message) {
        try {
          await replyCtxMedia(ctx, view.imageUrl, {
            caption: view.caption,
            ...keyboard,
          });
          try {
            await ctx.deleteMessage();
          } catch {
            // ignore delete permissions
          }
          return;
        } catch {
          // fallback below
        }
      }
      await replyCtxMedia(ctx, view.imageUrl, {
        caption: view.caption,
        ...keyboard,
      });
    };

    bot.catch((err) => {
      console.error('[YueStBot] Telegraf handler error:', err);
    });

    bot.start(async (ctx) => {
      if (!ctx.from) return;
      if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') {
        db.upsertGroup(String(ctx.chat.id), (ctx.chat as any).title || 'Telegram Group', ctx.chat.type);
      }
      const actor = extractActor(ctx.from);
      const startPayload = String((ctx as any).startPayload || '').trim();
      if (startPayload.startsWith('prod_')) {
        const prodId = Number(startPayload.slice(5));
        if (!Number.isNaN(prodId) && prodId > 0) {
          const view = await engine.handleCallback(actor, `shop:prod:${prodId}`);
          await sendView(ctx, view, false);
          return;
        }
      }
      if (startPayload === 'shop') {
        const view = await engine.handleCallback(actor, 'menu:shop');
        await sendView(ctx, view, false);
        return;
      }
      const view = await engine.renderMainMenu(actor);
      await sendView(ctx, view, false);
    });

    bot.on('my_chat_member', async (ctx) => {
      const chat = ctx.myChatMember?.chat as any;
      const newStatus = ctx.myChatMember?.new_chat_member?.status;
      if (!chat || !['group', 'supergroup', 'channel'].includes(chat.type)) return;
      if (newStatus === 'member' || newStatus === 'administrator') {
        const title =
          chat.title || (chat.username ? `@${chat.username}` : `Telegram ${chat.type}`);
        db.upsertGroup(String(chat.id), title, chat.type);
      } else if (newStatus === 'left' || newStatus === 'kicked') {
        db.deleteGroup(String(chat.id));
      }
    });

    bot.command('menu', async (ctx) => {
      if (!ctx.from) return;
      const actor = extractActor(ctx.from);
      const view = await engine.renderMainMenu(actor);
      await sendView(ctx, view, false);
    });

    bot.help(async (ctx) => {
      if (!ctx.from) return;
      const actor = extractActor(ctx.from);
      const view = await engine.handleCallback(actor, 'menu:help');
      await sendView(ctx, view, false);
    });

    bot.command('admin', async (ctx) => {
      if (!ctx.from) return;
      const actor = extractActor(ctx.from);
      const view = await engine.renderAdminMenu(actor);
      await sendView(ctx, view, false);
    });

    bot.command('groupmenu', async (ctx) => {
      if (!ctx.from) return;
      const actor = extractActor(ctx.from);
      const chatId = String(ctx.chat.id);
      if (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup') {
        db.upsertGroup(chatId, (ctx.chat as any).title || 'Group', ctx.chat.type);
      }
      const replyUser = (ctx.message as any)?.reply_to_message?.from;
      const targetId = replyUser ? String(replyUser.id) : actor.telegramId;
      const targetUsername = replyUser?.username || actor.username || 'member';
      const view = await engine.handleCallback(
        actor,
        `group:panel:${chatId}:${targetId}:${targetUsername}`
      );
      await sendView(ctx, view, false);
    });

    bot.on('new_chat_members', async (ctx) => {
      const chatId = String(ctx.chat.id);
      const groupTitle = (ctx.chat as any).title || 'Group';
      const group = db.upsertGroup(chatId, groupTitle, ctx.chat.type);
      if (!group.welcome_enabled) return;

      const lang: Lang = db.getSetting('default_language', 'id') === 'en' ? 'en' : 'id';
      const template = db.getSetting(
        lang === 'id' ? 'group_welcome_caption_id' : 'group_welcome_caption_en',
        I18N[lang].groupWelcomeDefault
      );

      for (const member of ctx.message.new_chat_members) {
        const displayName = member.username ? `@${member.username}` : member.first_name || 'Member';
        const caption = template
          .replace('{user}', displayName)
          .replace('{group}', groupTitle);

        const viewButtons: InlineButton[][] = [
          [
            { text: I18N[lang].btnShop, callback_data: 'menu:shop' },
            {
              text: I18N[lang].groupModTitle,
              callback_data: `group:panel:${chatId}:${member.id}:${member.username || 'member'}`,
            },
          ],
        ];
        await replyCtxMedia(
          ctx,
          db.getSetting('group_welcome_image', DEFAULT_IMAGES.groupWelcome),
          {
            caption,
            ...toTelegrafKeyboard(viewButtons),
          }
        );
      }
    });

    bot.on('left_chat_member', async (ctx) => {
      const chatId = String(ctx.chat.id);
      const groupTitle = (ctx.chat as any).title || 'Group';
      const group = db.upsertGroup(chatId, groupTitle, ctx.chat.type);
      if (!group.goodbye_enabled) return;

      const member = ctx.message.left_chat_member;
      const lang: Lang = db.getSetting('default_language', 'id') === 'en' ? 'en' : 'id';
      const template = db.getSetting(
        lang === 'id' ? 'group_goodbye_caption_id' : 'group_goodbye_caption_en',
        I18N[lang].groupGoodbyeDefault
      );
      const displayName = member.username ? `@${member.username}` : member.first_name || 'Member';
      const caption = template.replace('{user}', displayName).replace('{group}', groupTitle);

      await replyCtxMedia(ctx, db.getSetting('group_goodbye_image', DEFAULT_IMAGES.groupGoodbye), {
        caption,
      });
    });

    bot.on('callback_query', async (ctx) => {
      const cb = ctx.callbackQuery as any;
      const data: string = cb?.data || 'menu:home';
      if (!ctx.from) return;

      const actor = extractActor(ctx.from);

      // Handle real Telegram kick/ban for group moderation buttons
      if (data.startsWith('group:kick:') || data.startsWith('group:warn:')) {
        const parts = data.split(':');
        const action = parts[1];
        const chatId = parts[2];
        const targetId = Number(parts[3]);
        if (
          (ctx.chat?.type === 'group' || ctx.chat?.type === 'supergroup') &&
          !Number.isNaN(targetId)
        ) {
          try {
            const member = await ctx.telegram.getChatMember(chatId, ctx.from.id);
            if (!['creator', 'administrator'].includes(member.status)) {
              await ctx.answerCbQuery('Only group admins can moderate.', { show_alert: true });
              return;
            }
          } catch {
            // ignore in non-admin check contexts
          }
        }
        if (action === 'kick' && !Number.isNaN(targetId)) {
          try {
            await ctx.telegram.banChatMember(chatId, targetId);
            await ctx.telegram.unbanChatMember(chatId, targetId);
          } catch {
            // ignore if bot lacks kick permission or simulated user
          }
        }
      }

      // Handle inline Clone Bot approval/disable directly from @yumee_yue Telegram DM
      if (!isClone && data.startsWith('admin:verify_clone:')) {
        const cloneId = Number(data.split(':')[2]);
        const clone = db.updateCloneStatus(cloneId, 'Active');
        if (clone) {
          await this.startCloneBot(clone);
          await ctx.answerCbQuery('Clone Bot approved & started!');
          const v = await engine.handleCallback(actor, 'admin:clones');
          await sendView(ctx, v, true);
          return;
        }
      }

      if (!isClone && data.startsWith('admin:disable_clone:')) {
        const cloneId = Number(data.split(':')[2]);
        this.stopCloneBot(cloneId);
      }

      if (data === 'admin:bcast_now') {
        const products = db.listProducts(undefined, true).filter((p) => p.stock > 0);
        if (products.length > 0) {
          const pickedId = db.getSetting('broadcast_product_id', 'auto');
          const logs = db.listBroadcastLogs();
          const product =
            (pickedId !== 'auto' ? products.find((p) => String(p.id) === pickedId) : undefined) ||
            products[logs.length % products.length];
          const botInfoUsername = (ctx.botInfo as any)?.username || this.mainBotUsername;
          await this.sendBroadcast(db, product, bot, botInfoUsername);
          await ctx.answerCbQuery(`Siaran terkirim: ${product.name_id}`);
          const v = await engine.handleCallback(actor, 'admin:broadcast');
          await sendView(ctx, v, true);
          return;
        }
      }

      const view = await engine.handleCallback(actor, data);

      // If warn reached maxWarns in a real Telegram group, kick automatically
      if (data.startsWith('group:warn:') && view.caption.includes('otomatis di-kick')) {
        const parts = data.split(':');
        const chatId = parts[2];
        const targetId = Number(parts[3]);
        if (!Number.isNaN(targetId)) {
          try {
            await ctx.telegram.banChatMember(chatId, targetId);
            await ctx.telegram.unbanChatMember(chatId, targetId);
          } catch {
            // ignore permission errors
          }
        }
      }

      try {
        await ctx.answerCbQuery(view.toast || undefined);
      } catch {
        // ignore expired query
      }

      await sendView(ctx, view, true);
      await this.dispatchNotifications(bot, db, view.notifications);
    });

    const handleTelegramMediaUpload = async (ctx: any, fileId: string, ext: string) => {
      if (!ctx.from) return;
      const actor = extractActor(ctx.from);
      try {
        const fileLink = await ctx.telegram.getFileLink(fileId);
        if (fileLink.hostname !== 'api.telegram.org') return;
        const resp = await fetch(fileLink.href);
        if (!resp.ok) return;
        const buf = Buffer.from(await resp.arrayBuffer());
        if (buf.length === 0 || buf.length > 12 * 1024 * 1024) return;
        const uploadDir = path.resolve(process.cwd(), 'data', 'uploads');
        if (!fs.existsSync(uploadDir)) {
          fs.mkdirSync(uploadDir, { recursive: true });
        }
        const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.mp4'].includes(ext) ? ext : '.jpg';
        const filename = `tg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${safeExt}`;
        const dest = path.resolve(uploadDir, filename);
        if (!dest.startsWith(uploadDir + path.sep)) return;
        fs.writeFileSync(dest, buf);
        const view = await engine.handlePhotoInput(actor, `/uploads/${filename}`);
        if (view) {
          await sendView(ctx, view, false);
        }
      } catch (err) {
        console.error('[YueStBot] Media upload handling failed:', err);
      }
    };

    bot.on('photo', async (ctx) => {
      if (!ctx.from || !ctx.message?.photo?.length) return;
      const largest = ctx.message.photo[ctx.message.photo.length - 1];
      await handleTelegramMediaUpload(ctx, largest.file_id, '.jpg');
    });

    bot.on('animation', async (ctx) => {
      if (!ctx.from || !ctx.message?.animation) return;
      const anim = ctx.message.animation;
      const ext = anim.mime_type === 'image/gif' ? '.gif' : '.mp4';
      await handleTelegramMediaUpload(ctx, anim.file_id, ext);
    });

    bot.on('document', async (ctx) => {
      if (!ctx.from || !ctx.message?.document) return;
      const doc = ctx.message.document;
      const isGif =
        doc.mime_type === 'image/gif' ||
        (doc.file_name && doc.file_name.toLowerCase().endsWith('.gif'));
      if (!isGif) return;
      await handleTelegramMediaUpload(ctx, doc.file_id, '.gif');
    });

    bot.on('text', async (ctx) => {
      if (!ctx.from || !ctx.message?.text) return;
      if (ctx.message.text.startsWith('/')) return;

      const actor = extractActor(ctx.from);
      const view = await engine.handleTextInput(actor, ctx.message.text, (tok) =>
        this.verifyTelegramToken(tok)
      );
      if (!view) return;

      await sendView(ctx, view, false);
      await this.dispatchNotifications(bot, db, view.notifications);
    });
  }

  public stopMainBot() {
    if (this.mainBot) {
      try {
        this.mainBot.stop('disconnected');
      } catch {
        // ignore
      }
      this.mainBot = null;
    }
    this.runtimeStatus = {
      mainRunning: false,
      mainUsername: this.mainBotUsername,
      mainError: 'Token bot belum dipasang. Simpan token dari @BotFather di Admin Console.',
    };
  }

  public async startMainBot(tokenOverride?: string) {
    const storedEncrypted = mainDb.getSetting('main_bot_token_encrypted', '').trim();
    const storedDecrypted = storedEncrypted ? decryptBotToken(storedEncrypted) || '' : '';
    const token = (tokenOverride || process.env.BOT_TOKEN || storedDecrypted || '').trim();
    if (!token) {
      this.runtimeStatus = {
        mainRunning: false,
        mainUsername: this.mainBotUsername,
        mainError: 'Token bot belum dipasang. Simpan token permanen di Admin Console atau .env.',
      };
      return false;
    }

    if (this.mainBot) {
      try {
        this.mainBot.stop('restart');
      } catch {
        // ignore
      }
      this.mainBot = null;
    }

    try {
      const bot = new Telegraf(token);
      const me = await bot.telegram.getMe();
      this.mainBotUsername = me.username || this.mainBotUsername;
      this.wireBotHandlers(bot, mainDb, false);
      bot.launch({ dropPendingUpdates: true }).catch((err) => {
        console.error('[YueStBot] Polling error:', err);
      });
      this.mainBot = bot;
      this.runtimeStatus = {
        mainRunning: true,
        mainUsername: this.mainBotUsername,
        mainError: '',
      };
      console.log(`[YueStBot] Main Telegram bot @${this.mainBotUsername} is online.`);
      await this.bootActiveClones();
      return true;
    } catch (err: any) {
      this.runtimeStatus = {
        mainRunning: false,
        mainUsername: this.mainBotUsername,
        mainError: err?.message || 'Failed to authenticate BOT_TOKEN with Telegram API',
      };
      console.warn('[YueStBot] Could not launch main Telegram bot:', this.runtimeStatus.mainError);
      return false;
    }
  }

  public async bootActiveClones() {
    const clones = mainDb.listClones().filter((c) => c.status === 'Active');
    for (const clone of clones) {
      await this.startCloneBot(clone);
    }
  }

  public async startCloneBot(clone: CloneRecord): Promise<boolean> {
    if (this.cloneBots.has(clone.id)) return true;
    const plainToken = decryptBotToken(clone.bot_token_encrypted);
    if (!plainToken) return false;

    const cloneDb = getCloneDb(clone.db_path);
    cloneDb.setSetting('bot_name', `YuStore Clone · @${clone.bot_username || clone.clone_code}`);
    cloneDb.setSetting('admin_username', clone.owner_username || 'yumee_yue');

    try {
      const bot = new Telegraf(plainToken);
      const me = await bot.telegram.getMe();
      this.wireBotHandlers(bot, cloneDb, true);
      bot.launch({ dropPendingUpdates: true }).catch((err) => {
        console.error(`[Clone ${clone.clone_code}] Polling error:`, err);
      });
      this.cloneBots.set(clone.id, {
        bot,
        db: cloneDb,
        username: me.username || clone.bot_username,
      });
      console.log(`[Clone ${clone.clone_code}] Isolated bot @${me.username} started.`);
      return true;
    } catch (err) {
      console.warn(`[Clone ${clone.clone_code}] Could not connect to Telegram API (offline/test token):`, err);
      return false;
    }
  }

  public stopCloneBot(cloneId: number) {
    const entry = this.cloneBots.get(cloneId);
    if (entry) {
      try {
        entry.bot.stop('disabled');
      } catch {
        // ignore
      }
      this.cloneBots.delete(cloneId);
    }
  }

  public stopAll() {
    if (this.mainBot) {
      try {
        this.mainBot.stop('shutdown');
      } catch {
        // ignore
      }
      this.mainBot = null;
    }
    for (const [id] of this.cloneBots) {
      this.stopCloneBot(id);
    }
  }
}

export const telegrafManager = new TelegrafManager();
