import 'server-only';
import { google } from 'googleapis';
import type { NextRequest } from 'next/server';

/**
 * drive.file is a non-sensitive scope: the app can only read files the user explicitly picks in the
 * Google Picker. (drive.readonly is restricted and triggers the 100-user cap + security audit.)
 * Requested only when a user opens Drive import (incremental authorization), never at sign-in.
 */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const DRIVE_STATE_COOKIE = 'gdrive_oauth_state';
export const DRIVE_IMPORT_PATH = '/import/gdrive';

export function driveRedirectUri(req: NextRequest): string {
  const base = process.env.AUTH_URL?.replace(/\/$/, '') || req.nextUrl.origin;
  return `${base}/api/auth/google/drive/callback`;
}

export function driveOAuthClient(req: NextRequest) {
  return new google.auth.OAuth2(process.env.AUTH_GOOGLE_ID, process.env.AUTH_GOOGLE_SECRET, driveRedirectUri(req));
}
