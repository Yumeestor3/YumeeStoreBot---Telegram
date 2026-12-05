# YueStBot / YuStoreBot

Pastel pink & pastel blue Telegram Digital Store Bot (Node.js + Telegraf + SQLite) with interactive Web Bot Preview, `@yumee_yue` Admin Console, QRIS checkout, automated digital delivery, VIP subscriptions, isolated Clone Bot instances, group moderation, and scheduled product broadcasts.

## Cloud Hosting (Railway / Render / VPS / Docker)

1. **Push this repository to GitHub**.
2. **Create a Web Service** connected to your GitHub repo:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Persistent Disk / Volume**: Mount `/app/data` so your SQLite database (`yuestbot.db` and `clones/*.db`) stays permanent across redeploys.
3. **Set Environment Variables** (only `BOT_TOKEN` is required as a secret):
   - `BOT_TOKEN` — Token from `@BotFather`
   - `BOT_USERNAME` — e.g. `YueStBot`
   - `ADMIN_USERNAME` — `yumee_yue`
   - `ADMIN_TELEGRAM_ID` — Numeric Telegram user ID for `@yumee_yue` (optional)
   - `PORT` — `3000` (or provider-assigned port)

Admin Dashboard password is set once on first visit to **Admin Console** and stored permanently in SQLite. Clone Bot token encryption is handled automatically via server-side cryptography using `BOT_TOKEN`.

## Docker

```bash
docker build -t yuestbot .
docker run -d -p 3000:3000 -v yuest_data:/app/data --env-file .env yuestbot
```
