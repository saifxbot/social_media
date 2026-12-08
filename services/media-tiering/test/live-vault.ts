/*
 * Uploads or deletes one file in the HostBrr vault through the app's own SFTP code, so password
 * auth and the host-fingerprint check work as they do in the app. Used by live-large-file.sh
 * (run from the repository root):
 *
 *   npx tsx services/media-tiering/test/live-vault.ts put <local file> media/<name>.mp4
 *   npx tsx services/media-tiering/test/live-vault.ts delete media/<name>.mp4
 *
 * Reads HOSTBRR_SFTP_* and HOSTBRR_VAULT_DIR from .env.local, then .env (or the environment).
 */
import { config } from 'dotenv';
import { hostbrrDelete, hostbrrUpload } from '@/lib/media/hostbrrStorage';

config({ path: '.env.local', quiet: true });
config({ path: '.env', quiet: true });

async function main() {
  const [command, first, second] = process.argv.slice(2);
  if (command === 'put' && first && second) {
    const [size] = await hostbrrUpload([{ localPath: first, remotePath: second }]);
    console.log(size);
  } else if (command === 'delete' && first) {
    await hostbrrDelete(first);
  } else {
    throw new Error('usage: live-vault.ts put <local file> media/<name>.mp4 | delete media/<name>.mp4');
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
