import crypto from 'crypto';

const ALGO = 'aes-256-gcm';
const VERSION = 'v1';

function deriveKey(keyStr: string): Buffer {
  return crypto.createHash('sha256').update(keyStr, 'utf8').digest();
}

/**
 * Шифрует чувствительные данные (например, mnemonic) в строковый формат.
 * Если keyStr не задан — сохраняет как plain:... (НЕБЕЗОПАСНО, но удобно для локалки).
 */
export function encryptSecret(plaintext: string, keyStr?: string): string {
  if (!keyStr) return `plain:${plaintext}`;

  const key = deriveKey(keyStr);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);

  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${VERSION}:${iv.toString('base64')}:${tag.toString('base64')}:${ciphertext.toString('base64')}`;
}

export function decryptSecret(value: string, keyStr?: string): string {
  if (value.startsWith('plain:')) return value.slice('plain:'.length);

  const parts = value.split(':');
  const [version, ivB64, tagB64, dataB64] = parts;

  if (version !== VERSION) throw new Error(`Unsupported secret format: ${String(version)}`);
  if (!ivB64 || !tagB64 || !dataB64) throw new Error('Malformed secret value');
  if (!keyStr) throw new Error('SEED_ENCRYPTION_KEY is required to decrypt stored mnemonic');

  const key = deriveKey(keyStr);
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const data = Buffer.from(dataB64, 'base64');

  const decipher = crypto.createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);

  const plaintext = Buffer.concat([decipher.update(data), decipher.final()]);
  return plaintext.toString('utf8');
}


