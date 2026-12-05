import fs from 'node:fs';
import path from 'node:path';
import { Input, Markup, Telegraf } from 'telegraf';
import type { InputFile } from 'telegraf/types';
import { CloneRecord, DEFAULT_IMAGES, getCloneDb, mainDb, ProductRecord, StoreDatabase } from '../db/database.ts';
import { decryptBotToken } from '../utils/crypto.ts';
import { BotActor, BotEngine, BotNotification, BotView, InlineButton } from './engine.ts';
import { formatRupiah, I18N, Lang } from './i18n.ts';

function resolveTelegramPhoto(imageUrl: string): InputFile | string {
  if (!imageUrl) {
    return Input.fromLocalFile(path.resolve(process.cwd(), DEFAULT_IMAGES.welcome.replace(/^\//, '')));
  }
  if (imageUrl.startsWith('data:image/')) {
    const [header, base64 = ''] = imageUrl.split(',');
    const extMatch = header.match(/data:image\/([a-zA-Z0-9+]+);/);
    const ext = extMatch ? extMatch[1].replace('jpeg', 'jpg') : 'png';
    return Input.fromBuffer(Buffer.from(base64, 'base64'), `media.${ext}`);
  }
  if (imageUrl.startsWith('/src/') || imageUrl.startsWith('src/')) {
    const localPath = path.resolve(process.cwd(), imageUrl.replace(/^\//, ''));
    if (fs.existsSync(localPath)) {
      return Input.fromLocalFile(localPath);
    }
  }
  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
    return imageUrl;
  }
  const fallback = path.resolve(process.cwd(), DEFAULT_IMAGES.welcome.replace(/^\//, ''));
  return Input.fromLocalFile(fallback);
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

        const photo = resolveTelegramPhoto(note.imageUrl);
        await bot.telegram.sendPhoto(targetId, photo, {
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
      await this.mainBot.telegram.sendPhoto(userTelegramId, resolveTelegramPhoto(imageUrl), {
        caption,
        ...(buttons ? toTelegrafKeyboard(buttons) : {}),
      });
    } catch (err) {
      console.error('[YueStBot] Direct user message failed:', err);
    }
  }

  public async sendBroadcast(db: StoreDatabase, product: ProductRecord, botOverride?: Telegraf) {
    const bot = botOverride || this.mainBot;
    const groups = db.listGroups();
    const targetSetting = db.getSetting('broadcast_target_chat_id', 'all');
    const lang: Lang = db.getSetting('default_language', 'id') === 'en' ? 'en' : 'id';
    const t = I18N[lang];
    const name = lang === 'id' ? product.name_id : product.name_en;
    const desc = lang === 'id' ? product.description_id : product.description_en;

    const caption =
      `${t.broadcastTag}\n\n` +
      `✨ ${name}\n` +
      `💰 ${formatRupiah(product.price)} · Stok: ${product.stock}\n\n` +
      `${desc}`;

    const keyboard = toTelegrafKeyboard([
      [{ text: t.btnBuyNow, callback_data: `shop:prod:${product.id}` }],
      [{ text: t.btnShop, callback_data: 'menu:shop' }],
    ]);

    const targetChats =
      targetSetting && targetSetting !== 'all'
        ? [targetSetting]
        : groups.map((g) => g.chat_id);

    if (targetChats.length === 0) {
      db.recordBroadcast(product.id, name, 'none', 'skipped_no_groups');
      return;
    }

    for (const chatId of targetChats) {
      let status = 'recorded';
      if (bot) {
        try {
          await bot.telegram.sendPhoto(chatId, resolveTelegramPhoto(product.image_url), {
            caption,
            ...keyboard,
          });
          status = 'sent_telegram';
        } catch {
          status = 'recorded_offline_group';
        }
      }
      db.recordBroadcast(product.id, name, chatId, status);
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
      const photo = resolveTelegramPhoto(view.imageUrl);
      const keyboard = toTelegrafKeyboard(view.buttons);

      if (editMode && ctx.callbackQuery?.message) {
        try {
          await ctx.replyWithPhoto(photo, {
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
      await ctx.replyWithPhoto(photo, {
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
      const view = await engine.renderMainMenu(actor);
      await sendView(ctx, view, false);
    });

    bot.command('menu', async (ctx) => {
      if (!ctx.from) return;
      const actor = extractActor(ctx.from);
      const view = await engine.renderMainMenu(actor);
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
        await ctx.replyWithPhoto(
          resolveTelegramPhoto(db.getSetting('group_welcome_image', DEFAULT_IMAGES.groupWelcome)),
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

      await ctx.replyWithPhoto(
        resolveTelegramPhoto(db.getSetting('group_goodbye_image', DEFAULT_IMAGES.groupGoodbye)),
        { caption }
      );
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

      // Handle inline Clone Bot approval directly from @yumee_yue Telegram DM
      if (!isClone && data.startsWith('admin:verify_clone:')) {
        const cloneId = Number(data.split(':')[2]);
        const clone = db.updateCloneStatus(cloneId, 'Active');
        if (clone) {
          await this.startCloneBot(clone);
          await ctx.answerCbQuery('Clone Bot approved & started!');
          await ctx.reply(`✅ Clone Bot ${clone.clone_code} (@${clone.bot_username}) aktif & berjalan terisolasi.`);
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

  public async startMainBot(tokenOverride?: string) {
    const token = (tokenOverride || process.env.BOT_TOKEN || '').trim();
    if (!token) {
      this.runtimeStatus = {
        mainRunning: false,
        mainUsername: this.mainBotUsername,
        mainError: 'BOT_TOKEN not configured in .env (running in Web Console & Simulator mode)',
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
