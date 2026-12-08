import { isTieredPath, mediaIdForPath } from '../../src/lib/media/tiering';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/** `<creator>/videos/<video>/<stem>.<ext>`, the key a library video has on the HostBrr public site. */
const LIBRARY_FILE_RE = new RegExp(`^${UUID}/videos/(${UUID})/([A-Za-z0-9-]+)\\.(mp4|m4v|mov|webm|mkv)$`, 'i');

/** Same check as scripts/migrate-videos-to-hostbrr.ts: plain file names with an extension the Worker serves. */
const UPLOAD_FILE_RE = /^videos\/([A-Za-z0-9_-][A-Za-z0-9._-]*\.(?:mp4|m4v|mov|webm|mkv))$/i;

/** The start of a library key, as a Postgres regular expression (use with `~*`). */
export const LIBRARY_PREFIX_SQL_RE = `^${UUID}/videos/${UUID}/`;

/** The vault name only when the media Worker and the app accept it. */
function accepted(vaultPath: string): string | null {
  try {
    if (!isTieredPath(vaultPath)) return null;
    mediaIdForPath(vaultPath);
    return vaultPath;
  } catch {
    return null;
  }
}

/**
 * Vault name of a library file: `<c>/videos/<v>/source.mp4` -> `media/lib-<v>.mp4`. There is no
 * `_` in the name, so players never rewrite it to a `_480p` sibling and it is its own rendition
 * family. A stem other than `source` is kept: `.../<v>/<stem>.mp4` -> `media/lib-<v>-<stem>.mp4`.
 */
export function libraryVaultPath(storagePath: string): string | null {
  const match = LIBRARY_FILE_RE.exec(storagePath);
  if (!match) return null;
  const [, video, stem, ext] = match;
  return accepted(`media/lib-${video.toLowerCase()}${stem === 'source' ? '' : `-${stem}`}.${ext.toLowerCase()}`);
}

/** `videos/<name>` -> `media/<name>` (renditions keep their `_<label>` suffix and so their family). */
export function uploadVaultPath(fileName: string): string | null {
  const match = UPLOAD_FILE_RE.exec(fileName);
  return match ? accepted(`media/${match[1]}`) : null;
}

export type LinkState = 'link' | 'already-linked' | 'missing-source' | 'conflict';

/**
 * What to do for one file, from the sizes of the public file and of the vault name (null = no such
 * file). A vault file with no public file beside it counts as linked: a re-run after the public
 * name was removed must still be able to finish registering and repointing it.
 */
export function classifyLink(publicSize: number | null, vaultSize: number | null): LinkState {
  if (vaultSize === null) return publicSize === null ? 'missing-source' : 'link';
  if (publicSize === null || publicSize === vaultSize) return 'already-linked';
  return 'conflict';
}
