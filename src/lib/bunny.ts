import fs from 'fs';
import { VIDEO_RENDITIONS, type VideoRenditionLabel } from '@/lib/videoQuality';
import { hostbrrPublicDelete, hostbrrPublicPut, isHostbrrPublicStoreEnabled } from '@/lib/storage/hostbrrPublicStore';
import { isVideoFile, videoFilesBaseUrl } from '@/lib/storage/videoFiles';

export interface BunnyFile {
  Guid: string;
  StorageZoneName: string;
  Path: string;
  ObjectName: string;
  Length: number;
  LastChanged: string;
  IsDirectory: boolean;
  ServerId: number;
  ArrayNumber: number;
  DateCreated: string;
  UserId: string;
  ContentType: string;
  StorageZoneId: number;
  Checksum: string;
  ReplicatedZones: string;
}

export interface VideoItem {
  id: string;
  name: string;
  thumbnail: string;
  qualities: Partial<Record<VideoRenditionLabel, string>>;
  dateCreated: string;
}

// Simplified config - only 3 env vars needed
const getConfig = () => ({
  storageZone: process.env.BUNNY_STORAGE_ZONE!,
  apiKey: process.env.BUNNY_API_KEY!,
  cdnBase: process.env.BUNNY_CDN_BASE!,
});

/*
 * With HOSTBRR_PUBLIC_DIR set, uploads and deletes below go to the HostBrr box instead of Bunny
 * storage (see src/lib/storage/hostbrrPublicStore.ts); BUNNY_CDN_BASE then names the site on the
 * box that serves those files, so the URLs returned here stay `${BUNNY_CDN_BASE}/<path>`, except
 * video files, which use VIDEO_FILES_BASE_URL when set (the same folder on a DNS-only hostname:
 * Cloudflare, which proxies the public site, restricts video going through its CDN).
 */
function publicUrl(remotePath: string): string {
  const { cdnBase } = getConfig();
  if (!cdnBase) throw new Error('BUNNY_CDN_BASE must be set to the public files base URL');
  const base = (isVideoFile(remotePath) && videoFilesBaseUrl()) || cdnBase.replace(/\/+$/, '');
  return `${base}/${remotePath.replace(/^\/+/, '')}`;
}

export async function bunnyUpload(localPath: string, remotePath: string): Promise<string> {
  if (isHostbrrPublicStoreEnabled()) {
    await hostbrrPublicPut(localPath, remotePath);
    return publicUrl(remotePath);
  }
  const config = getConfig();
  const fileBuffer = fs.readFileSync(localPath);

  const url = `https://storage.bunnycdn.com/${config.storageZone}/${remotePath}`;

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      AccessKey: config.apiKey,
      'Content-Type': 'application/octet-stream',
    },
    body: new Uint8Array(fileBuffer),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Bunny upload failed: ${res.status} ${text}`);
  }

  return `${config.cdnBase}/${remotePath}`;
}

export async function bunnyUploadBuffer(buffer: Buffer, remotePath: string): Promise<string> {
  if (isHostbrrPublicStoreEnabled()) {
    await hostbrrPublicPut(buffer, remotePath);
    return publicUrl(remotePath);
  }
  const config = getConfig();

  if (!config.storageZone || !config.apiKey || !config.cdnBase) {
    throw new Error(
      `Missing Bunny CDN environment variables (storageZone=${config.storageZone ? 'ok' : 'MISSING'}, apiKey=${
        config.apiKey ? 'ok' : 'MISSING'
      }, cdnBase=${config.cdnBase ? 'ok' : 'MISSING'})`,
    );
  }

  const url = `https://storage.bunnycdn.com/${config.storageZone}/${remotePath}`;

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      AccessKey: config.apiKey,
      'Content-Type': 'application/octet-stream',
    },
    body: new Uint8Array(buffer),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Bunny upload failed: ${res.status} ${text}`);
  }

  return `${config.cdnBase}/${remotePath}`;
}

export async function bunnyDelete(remotePath: string): Promise<boolean> {
  if (isHostbrrPublicStoreEnabled()) {
    await hostbrrPublicDelete(remotePath);
    return true;
  }
  const config = getConfig();

  const url = `https://storage.bunnycdn.com/${config.storageZone}/${remotePath}`;

  const res = await fetch(url, {
    method: 'DELETE',
    headers: { AccessKey: config.apiKey },
  });

  if (!res.ok) {
    if (res.status === 404) {
      return true; // File does not exist on storage or already deleted; treat as idempotent success
    }
    const text = await res.text();
    throw new Error(`Bunny delete failed: ${res.status} ${text}`);
  }

  return true;
}

export async function bunnyListFiles(folder: string): Promise<BunnyFile[]> {
  const config = getConfig();

  const url = `https://storage.bunnycdn.com/${config.storageZone}/${folder}/`;

  const res = await fetch(url, {
    method: 'GET',
    headers: { AccessKey: config.apiKey },
  });

  if (!res.ok) {
    // Return empty array if folder doesn't exist
    if (res.status === 404) return [];
    const text = await res.text();
    throw new Error(`Bunny list failed: ${res.status} ${text}`);
  }

  return res.json();
}

export async function bunnyGetVideos(): Promise<VideoItem[]> {
  const config = getConfig();

  // List videos and thumbnails
  const [videos, thumbnails] = await Promise.all([bunnyListFiles('videos'), bunnyListFiles('thumbnails')]);

  // Group videos by base name
  const videoMap = new Map<string, VideoItem>();

  for (const file of videos) {
    // Extract base name: "filename_720p.mp4" -> "filename"
    const match = file.ObjectName.match(/^(.+)_(1080p|720p|480p|360p)\.mp4$/);
    if (!match) continue;

    const baseName = match[1];
    const quality = match[2] as VideoRenditionLabel;

    if (!videoMap.has(baseName)) {
      videoMap.set(baseName, {
        id: baseName,
        name: baseName.replace(/^\d+_/, ''), // Remove timestamp prefix
        thumbnail: '',
        qualities: {},
        dateCreated: file.DateCreated,
      });
    }

    const video = videoMap.get(baseName)!;
    video.qualities[quality] = `${config.cdnBase}/videos/${file.ObjectName}`;
  }

  // Match thumbnails
  for (const thumb of thumbnails) {
    const match = thumb.ObjectName.match(/^(.+)_thumb\.jpg$/);
    if (!match) continue;

    const baseName = match[1];
    if (videoMap.has(baseName)) {
      videoMap.get(baseName)!.thumbnail = `${config.cdnBase}/thumbnails/${thumb.ObjectName}`;
    }
  }

  // Return as sorted array (newest first)
  return Array.from(videoMap.values()).sort(
    (a, b) => new Date(b.dateCreated).getTime() - new Date(a.dateCreated).getTime(),
  );
}

export async function bunnyGetVideo(videoId: string): Promise<VideoItem | null> {
  const videos = await bunnyGetVideos();
  return videos.find((v) => v.id === videoId) || null;
}

export async function bunnyDeleteVideo(videoId: string): Promise<boolean> {
  // Delete every rendition plus the thumbnail; missing renditions just fail to delete.
  const filesToDelete = [
    ...VIDEO_RENDITIONS.map((r) => `videos/${videoId}_${r.label}.mp4`),
    `thumbnails/${videoId}_thumb.jpg`,
  ];

  const results = await Promise.allSettled(filesToDelete.map((path) => bunnyDelete(path)));

  // Check if at least one file was deleted successfully
  const anySuccess = results.some((r) => r.status === 'fulfilled' && r.value === true);

  if (!anySuccess) {
    throw new Error('Failed to delete video files');
  }

  return true;
}

export function getBunnyCdnUrl(path: string): string {
  const config = getConfig();
  return `${config.cdnBase}/${path}`;
}
