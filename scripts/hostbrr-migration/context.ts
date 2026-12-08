import type { Db } from './db';
import type { Report } from './report';

export const STEPS = ['users', 'channels', 'videos', 'paths', 'posts', 'playlists'] as const;
export type Step = (typeof STEPS)[number];

export interface Context {
  source: Db;
  target: Db;
  /** Source database name, recorded in each video's sync snapshot. */
  sourceDb: string;
  apply: boolean;
  steps: Set<Step>;
  batchSize: number;
  /** Source creator ids the run is limited to (--creator), or null for all. */
  creatorScope: string[] | null;
  report: Report;
  /** One timestamp for the whole run, so a re-run's snapshots compare equal. */
  syncedAt: string;
}

/** What the steps learn about each other as they run. */
export interface Mappings {
  /** Source creator id -> Amanah User.id (a `planned:` id in a dry run). */
  users: Map<string, string>;
  /** Source channel id -> Amanah Channel.id (negative placeholder in a dry run). */
  channels: Map<string, number>;
  /** YouTube ids the videos step would insert (dry run only), so playlists can be estimated. */
  plannedVideoIds: Set<string>;
}

export function scopeClause(ctx: Context, column: string, params: unknown[]): string {
  if (!ctx.creatorScope) return '';
  params.push(ctx.creatorScope);
  return ` AND ${column} = ANY($${params.length}::uuid[])`;
}
