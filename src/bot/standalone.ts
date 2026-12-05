import 'dotenv/config';
import { mainDb } from '../db/database.ts';
import { startSchedulers, stopSchedulers } from './scheduler.ts';
import { telegrafManager } from './telegrafManager.ts';

async function bootstrapStandalone() {
  console.log('🌸 Starting YueStBot / YuStoreBot (Termux Standalone Mode)...');
  const ok = await telegrafManager.startMainBot();
  if (!ok) {
    console.error('❌ BOT_TOKEN missing or invalid. Please configure BOT_TOKEN in your .env file.');
    process.exit(1);
  }
  startSchedulers();
  console.log(`✅ Database ready at ${mainDb.dbPath}`);
}

process.once('SIGINT', () => {
  stopSchedulers();
  telegrafManager.stopAll();
  process.exit(0);
});

process.once('SIGTERM', () => {
  stopSchedulers();
  telegrafManager.stopAll();
  process.exit(0);
});

bootstrapStandalone();
