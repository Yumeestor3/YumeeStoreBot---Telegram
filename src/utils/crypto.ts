import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const EPHEMERAL_KEY = crypto.randomBytes(32);

function getSessionSecret(): Buffer {
  const envSecret = process.env.SESSION_SECRET || process.env.ADMIN_PASSCODE;
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  return EPHEMERAL_KEY;
}

function getOrCreatePersistentVaultKey(): Buffer {
  const dataDir = path.resolve(process.cwd(), 'data');
  const keyFile = path.resolve(dataDir, '.vault_key');
  if (!keyFile.startsWith(dataDir + path.sep)) {
    return EPHEMERAL_KEY;
  }
  try {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    if (fs.existsSync(keyFile)) {
      const hex = fs.readFileSync(keyFile, 'utf8').trim();
      if (/^[0-9a-f]{64}$/i.test(hex)) {
        return Buffer.from(hex, 'hex');
      }
    }
    const generated = crypto.randomBytes(32);
    fs.writeFileSync(keyFile, generated.toString('hex'), { mode: 0o600 });
    return generated;
  } catch {
    return EPHEMERAL_KEY;
  }
}

function getTokenEncryptionKey(): Buffer {
  const envKey = process.env.TOKEN_ENCRYPTION_KEY;
  if (envKey && envKey.length >= 8) {
    return crypto.createHash('sha256').update(`yuest-token-key:${envKey}`).digest();
  }
  return getOrCreatePersistentVaultKey();
}

function getLegacyTokenEncryptionKeys(): Buffer[] {
  const keys: Buffer[] = [];
  for (const raw of [process.env.BOT_TOKEN, process.env.ADMIN_PASSCODE]) {
    if (raw && raw.length >= 8) {
      keys.push(crypto.createHash('sha256').update(`yuest-token-key:${raw}`).digest());
    }
  }
  return keys;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function signAdminSessionToken(username: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: username,
      role: 'admin',
      iat: Date.now(),
      exp: Date.now() + 1000 * 60 * 60 * 24, // 24h
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAdminSessionToken(token: string): { sub: string; role: string } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expected = crypto
      .createHmac('sha256', getSessionSecret())
      .update(payload)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || typeof data.exp !== 'number' || data.exp < Date.now()) {
      return null;
    }
    return { sub: String(data.sub || 'yumee_yue'), role: String(data.role || 'admin') };
  } catch {
    return null;
  }
}

export function encryptBotToken(plainToken: string): string {
  const key = getTokenEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainToken, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptWithKey(cipherText: string, key: Buffer): string | null {
  const [ivHex, tagHex, dataHex] = cipherText.split(':');
  if (!ivHex || !tagHex || !dataHex) return null;
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function decryptBotToken(cipherText: string): string | null {
  const candidates = [getTokenEncryptionKey(), ...getLegacyTokenEncryptionKeys()];
  for (const key of candidates) {
    try {
      const plain = decryptWithKey(cipherText, key);
      if (plain) return plain;
    } catch {
      // try next fallback key
    }
  }
  return null;
}

export function maskBotToken(token: string): string {
  const parts = token.split(':');
  if (parts.length !== 2) return '••••••:••••••••';
  const botId = parts[0];
  const secret = parts[1];
  const tail = secret.slice(-4);
  return `${botId.slice(0, 4)}•••:••••••${tail}`;
}
