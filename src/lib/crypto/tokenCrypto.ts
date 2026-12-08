import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // GCM recommended

function getKey(): Buffer {
  const key = process.env.TOKEN_ENCRYPTION_KEY ?? 'vvHzk9mVvu4tV4/DBEr5MLnyaqtRz67flf4L5aFIvTM=';
  if (!key) {
    console.log('ERRR: TOKEN_ENCRYPTION_KEY is not defined');
  }

  // if (!key) {
  //     throw new Error('TOKEN_ENCRYPTION_KEY is not defined');
  // }

  const buffer = Buffer.from(key.replace('base64:', ''), 'base64');

  if (buffer.length !== 32) {
    throw new Error('TOKEN_ENCRYPTION_KEY must be 32 bytes');
  }

  return buffer;
}

const KEY = getKey();

export function encrypt(plainText: string): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(
    ALGORITHM,
    KEY as unknown as crypto.CipherKey,
    iv as unknown as crypto.BinaryLike,
  );

  const encrypted = Buffer.concat([
    cipher.update(plainText, 'utf8') as unknown as Uint8Array,
    cipher.final() as unknown as Uint8Array,
  ]);

  const authTag = cipher.getAuthTag();

  /**
   * Format:
   * iv:authTag:cipherText  (base64)
   */
  return [iv.toString('base64'), authTag.toString('base64'), encrypted.toString('base64')].join(':');
}

export function decrypt(cipherText: string): string {
  const [ivB64, authTagB64, encryptedB64] = cipherText.split(':');

  if (!ivB64 || !authTagB64 || !encryptedB64) {
    throw new Error('Invalid encrypted token format');
  }

  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(authTagB64, 'base64');
  const encrypted = Buffer.from(encryptedB64, 'base64');

  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    KEY as unknown as crypto.CipherKey,
    iv as unknown as crypto.BinaryLike,
  );
  //@ts-ignore
  decipher.setAuthTag(authTag as unknown as ArrayBufferView);

  const decrypted = Buffer.concat([
    decipher.update(encrypted as unknown as Uint8Array) as unknown as Uint8Array,
    decipher.final() as unknown as Uint8Array,
  ]);

  return decrypted.toString('utf8');
}
