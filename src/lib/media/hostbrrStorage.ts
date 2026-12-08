import { createHash } from 'crypto';
import path from 'path';
import type SftpClient from 'ssh2-sftp-client';
import { isTieredPath } from './tiering';

/*
 * The HostBrr StorageBox speaks SFTP, not S3. Files go into the vault folder that
 * hostbrr/public_html/serve.php serves from (HOSTBRR_VAULT_DIR, as seen over SFTP).
 *
 * No `server-only` import: the BullMQ video worker runs this outside Next.
 */

function privateKey(): string | undefined {
  // PEM keys in .env files are often written on one line with literal "\n".
  return process.env.HOSTBRR_SFTP_PRIVATE_KEY?.replace(/\\n/g, '\n') || undefined;
}

/**
 * OpenSSH-style "SHA256:<base64>" fingerprint check, so a spoofed server can't receive
 * uploads or delete requests. Without a configured fingerprint every server is refused.
 */
function hostVerifier(key: Buffer): boolean {
  const expected = process.env.HOSTBRR_SFTP_HOST_FINGERPRINT;
  if (!expected) return false;
  const actual = `SHA256:${createHash('sha256').update(new Uint8Array(key)).digest('base64').replace(/=+$/, '')}`;
  return actual === expected.replace(/=+$/, '');
}

/** Only plain files directly under media/ are ever written or deleted on the box. */
function assertMediaPath(remotePath: string): void {
  if (!isTieredPath(remotePath)) throw new Error(`Refusing to touch "${remotePath}" on the box: not a media/ file`);
}

/**
 * One SFTP session to the box, closed when `fn` settles. Used for the vault (below) and for
 * the public files folder (src/lib/storage/hostbrrPublicStore.ts).
 */
export async function withHostbrrSftp<T>(fn: (sftp: SftpClient) => Promise<T>): Promise<T> {
  if (!process.env.HOSTBRR_SFTP_HOST || !process.env.HOSTBRR_SFTP_USER) {
    throw new Error('HOSTBRR_SFTP_HOST and HOSTBRR_SFTP_USER must be set');
  }
  const { default: Client } = await import('ssh2-sftp-client');
  const sftp = new Client('amanah-media');
  await sftp.connect({
    host: process.env.HOSTBRR_SFTP_HOST,
    port: Number(process.env.HOSTBRR_SFTP_PORT || 22),
    username: process.env.HOSTBRR_SFTP_USER,
    password: process.env.HOSTBRR_SFTP_PASSWORD || undefined,
    privateKey: privateKey(),
    hostVerifier,
    readyTimeout: 20_000,
  });
  try {
    return await fn(sftp);
  } finally {
    await sftp.end().catch(() => undefined);
  }
}

async function withSftp<T>(fn: (sftp: SftpClient, vaultDir: string) => Promise<T>): Promise<T> {
  const vaultDir = (process.env.HOSTBRR_VAULT_DIR ?? '').replace(/\/+$/, '');
  if (!vaultDir) throw new Error('HOSTBRR_VAULT_DIR must be set');
  return withHostbrrSftp((sftp) => fn(sftp, vaultDir));
}

/**
 * Uploads files into the vault. Each is written as `<name>.part` and renamed when
 * complete, so the gate never serves a half-uploaded master. Returns the stored sizes.
 */
export async function hostbrrUpload(files: { localPath: string; remotePath: string }[]): Promise<number[]> {
  files.forEach((file) => assertMediaPath(file.remotePath));
  return withSftp(async (sftp, vaultDir) => {
    const sizes: number[] = [];
    // One SFTP session, so the files go up one after another.
    /* eslint-disable no-await-in-loop */
    for (const file of files) {
      const target = `${vaultDir}/${file.remotePath}`;
      await sftp.mkdir(path.posix.dirname(target), true);
      const partial = `${target}.part`;
      await sftp.fastPut(file.localPath, partial);
      if (await sftp.exists(target)) await sftp.delete(target);
      await sftp.rename(partial, target);
      sizes.push((await sftp.stat(target)).size);
    }
    /* eslint-enable no-await-in-loop */
    return sizes;
  });
}

/** Deletes files from the vault over one SFTP session; files already gone are not an error. */
export async function hostbrrDelete(remotePaths: string | string[]): Promise<void> {
  const paths = typeof remotePaths === 'string' ? [remotePaths] : remotePaths;
  paths.forEach(assertMediaPath);
  if (paths.length === 0) return;
  await withSftp(async (sftp, vaultDir) => {
    /* eslint-disable no-await-in-loop */
    for (const remotePath of paths) {
      const target = `${vaultDir}/${remotePath}`;
      if (await sftp.exists(target)) await sftp.delete(target);
    }
    /* eslint-enable no-await-in-loop */
  });
}
