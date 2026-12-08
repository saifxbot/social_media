import crypto from 'crypto';

let bcrypt: any = null;
try {
  bcrypt = require('bcryptjs');
} catch (e) {
  bcrypt = null;
}

const SALT_ROUNDS = 12;

/**
 * Hash a password using bcrypt (or crypto fallback)
 */
export async function hashPassword(password: string): Promise<string> {
  if (bcrypt && typeof bcrypt.hash === 'function') {
    return bcrypt.hash(password, SALT_ROUNDS);
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
}

/**
 * Verify a password against a hash
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!hash) return false;

  if (bcrypt && typeof bcrypt.compare === 'function' && !hash.includes(':')) {
    return bcrypt.compare(password, hash);
  }

  if (hash.includes(':')) {
    const [salt, originalHash] = hash.split(':');
    const verifyHash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
    return crypto.timingSafeEqual(Buffer.from(originalHash), Buffer.from(verifyHash));
  }

  return false;
}
