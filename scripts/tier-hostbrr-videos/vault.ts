import path from 'path';
import type { SFTPWrapper } from 'ssh2';
import { withHostbrrSftp } from '../../src/lib/media/hostbrrStorage';
import { isTieredPath } from '../../src/lib/media/tiering';
import { assertPublicPath } from '../../src/lib/storage/hostbrrPublicStore';

/** SFTP status codes the linker tells apart (ssh2 puts them on `err.code`). */
const NO_SUCH_FILE = 2;
const PERMISSION_DENIED = 3;
const FAILURE = 4;

/** The server will not hard-link here (other filesystem, no permission, no extension). Nothing is copied instead. */
export class LinkRefused extends Error {}

export interface VaultLinker {
  /** Size of a file in the public folder (`<creator>/videos/...`), or null when there is none. */
  publicSize(storagePath: string): Promise<number | null>;
  /** Size of a file in the vault (`media/...`), or null when there is none. */
  vaultSize(remotePath: string): Promise<number | null>;
  /** Hard-links the public file into the vault and returns its size. Never copies; throws LinkRefused when the server won't link. */
  link(storagePath: string, remotePath: string): Promise<number>;
  /** Removes only the vault name (the public file is another link to the same data and stays). */
  unlinkVault(remotePath: string): Promise<void>;
}

function folder(name: 'HOSTBRR_VAULT_DIR' | 'HOSTBRR_PUBLIC_DIR'): string {
  const dir = (process.env[name] ?? '').replace(/\/+$/, '');
  if (!dir) throw new Error(`${name} must be set`);
  return dir;
}

/** Same rule as the app's own vault code: only plain files directly under media/ are touched. */
function assertMediaPath(remotePath: string): void {
  if (!isTieredPath(remotePath)) throw new Error(`Refusing to touch "${remotePath}" on the box: not a media/ file`);
}

function code(err: unknown): number | undefined {
  return (err as { code?: number } | null)?.code;
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * One SFTP session (same host check and login as the app) with what the tiering script needs:
 * sizes and the `hardlink@openssh.com` extension, which ssh2 sends without a shell.
 */
export async function withVaultLinker<T>(fn: (linker: VaultLinker) => Promise<T>): Promise<T> {
  const vaultDir = folder('HOSTBRR_VAULT_DIR');
  const publicDir = folder('HOSTBRR_PUBLIC_DIR');
  return withHostbrrSftp(async (client) => {
    // ssh2-sftp-client keeps its ssh2 SFTP channel here; its own stat() hides the status code.
    const raw = (client as unknown as { sftp?: SFTPWrapper }).sftp;
    if (typeof raw?.ext_openssh_hardlink !== 'function') {
      throw new Error('The SFTP client does not expose ssh2 hard links (ssh2-sftp-client changed?)');
    }

    const size = (remote: string): Promise<number | null> =>
      new Promise((resolve, reject) => {
        raw.stat(remote, (err, stats) => {
          if (err) return code(err) === NO_SUCH_FILE ? resolve(null) : reject(err);
          if (!stats.isFile()) return reject(new Error(`${remote} on the box is not a regular file`));
          return resolve(stats.size);
        });
      });

    const hardlink = (target: string, linkPath: string): Promise<void> =>
      new Promise((resolve, reject) => {
        try {
          raw.ext_openssh_hardlink(target, linkPath, (err) => (err ? reject(err) : resolve()));
        } catch (err) {
          // ssh2 throws here when the server did not advertise the extension.
          reject(err);
        }
      });

    return fn({
      async publicSize(storagePath) {
        return size(`${publicDir}/${assertPublicPath(storagePath)}`);
      },
      async vaultSize(remotePath) {
        assertMediaPath(remotePath);
        return size(`${vaultDir}/${remotePath}`);
      },

      async link(storagePath, remotePath) {
        assertMediaPath(remotePath);
        const source = `${publicDir}/${assertPublicPath(storagePath)}`;
        const target = `${vaultDir}/${remotePath}`;
        await client.mkdir(path.posix.dirname(target), true);
        try {
          await hardlink(source, target);
        } catch (err) {
          // A name that appeared meanwhile is an ordinary failure of this file, not a refusal to link.
          if ((await size(target).catch(() => null)) !== null) {
            throw new Error(`${remotePath} already exists in the vault`);
          }
          const status = code(err);
          if (status === PERMISSION_DENIED || status === FAILURE || /does not support/i.test(message(err))) {
            throw new LinkRefused(`${message(err)} (${source} -> ${target})`);
          }
          throw err;
        }
        const [linked, original] = await Promise.all([size(target), size(source)]);
        if (linked === null || linked !== original) {
          throw new Error(
            `${remotePath} has ${linked ?? 'no'} bytes after linking, the public file has ${original ?? 'none'}`,
          );
        }
        return linked;
      },

      async unlinkVault(remotePath) {
        assertMediaPath(remotePath);
        const target = `${vaultDir}/${remotePath}`;
        if (await client.exists(target)) await client.delete(target);
      },
    });
  });
}
