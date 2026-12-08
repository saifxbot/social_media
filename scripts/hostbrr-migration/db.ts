import pg from 'pg';

export type Db = pg.Client;

// Prisma stores `timestamp without time zone` values in UTC; read them as UTC (pg's default
// would read them in the machine's local zone and shift them on the way back in).
pg.types.setTypeParser(pg.types.builtins.TIMESTAMP, (value) => new Date(`${value.replace(' ', 'T')}Z`));

export function maskUrl(url: string): string {
  return url.replace(/:\/\/([^:/@]+):[^@]*@/, '://$1:***@');
}

export function databaseName(url: string): string {
  return new URL(url).pathname.replace(/^\//, '');
}

/**
 * Timestamps are stored as `timestamp without time zone` in UTC by Prisma, so every session runs
 * in UTC. The source session is read-only at the server: nothing in this migration can write it.
 */
export async function connect(url: string, opts: { readOnly: boolean }): Promise<Db> {
  const client = new pg.Client({ connectionString: url, application_name: 'hostbrr-migration' });
  await client.connect();
  await client.query("SET TIME ZONE 'UTC'");
  if (opts.readOnly) await client.query('SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY');
  return client;
}

export async function inTransaction<T>(db: Db, fn: () => Promise<T>): Promise<T> {
  await db.query('BEGIN');
  try {
    const result = await fn();
    await db.query('COMMIT');
    return result;
  } catch (err) {
    await db.query('ROLLBACK').catch(() => undefined);
    throw err;
  }
}

/**
 * Run a batch in one transaction; if it fails, retry each item in its own transaction so one bad
 * row cannot block the rest, and report the items that still fail.
 */
export async function applyBatch<T>(
  db: Db,
  items: T[],
  write: (items: T[]) => Promise<void>,
  onItemError: (item: T, err: unknown) => void,
): Promise<void> {
  if (!items.length) return;
  try {
    await inTransaction(db, () => write(items));
  } catch {
    for (const item of items) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await inTransaction(db, () => write([item]));
      } catch (err) {
        onItemError(item, err);
      }
    }
  }
}

/** Tables this migration inserts into (each has an `id` serial). */
export const SERIAL_TABLES = ['Channel', 'Video', 'VideoStats', 'Post', 'VisualMedia', 'Playlist', 'PlaylistItem'];

export interface SequenceState {
  table: string;
  sequenceAt: number;
  maxId: number;
}

/**
 * Id sequences that are behind their table's highest id (rows loaded with explicit ids without
 * advancing the sequence). Every insert, the app's own included, would then hit an existing id.
 */
export async function sequencesBehind(db: Db, tables: string[]): Promise<SequenceState[]> {
  const behind: SequenceState[] = [];
  for (const table of tables) {
    // eslint-disable-next-line no-await-in-loop
    const { rows } = await db.query<{ seq: string; max: string | null }>(
      `SELECT pg_sequence_last_value(pg_get_serial_sequence($1, 'id')::regclass) AS seq,
              (SELECT max(id) FROM "${table}") AS max`,
      [`"${table}"`],
    );
    const sequenceAt = Number(rows[0].seq ?? 0);
    const maxId = Number(rows[0].max ?? 0);
    if (maxId > sequenceAt) behind.push({ table, sequenceAt, maxId });
  }
  return behind;
}

/**
 * Moves each lagging sequence up to its table's highest id. Never moves a sequence down: the new
 * value is the larger of the highest id and the sequence's current value, read in the same
 * statement. (pg_sequence_last_value is null for a sequence never used, which GREATEST ignores.)
 */
export async function advanceSequences(db: Db, states: SequenceState[]): Promise<void> {
  for (const { table } of states) {
    // eslint-disable-next-line no-await-in-loop
    await db.query(
      `SELECT setval(pg_get_serial_sequence($1, 'id'),
                     GREATEST((SELECT COALESCE(max(id), 1) FROM "${table}"),
                              pg_sequence_last_value(pg_get_serial_sequence($1, 'id')::regclass)))`,
      [`"${table}"`],
    );
  }
}

/** Ids from a table's own sequence, so related rows can be written in the same statement batch. */
export async function reserveIds(db: Db, table: string, count: number): Promise<number[]> {
  if (!count) return [];
  const { rows } = await db.query<{ id: string }>(
    `SELECT nextval(pg_get_serial_sequence($1, 'id')) AS id FROM generate_series(1, $2)`,
    [`"${table}"`, count],
  );
  return rows.map((r) => Number(r.id));
}

export interface Column {
  name: string;
  /** SQL type cast for the placeholder, e.g. `"VideoStatus"` or `jsonb`. */
  cast?: string;
}

/** `INSERT INTO "T" (...) VALUES (...), (...)` with one placeholder per value. */
export async function insertRows(
  db: Db,
  table: string,
  columns: Column[],
  rows: unknown[][],
  suffix = '',
): Promise<pg.QueryResult> {
  const values: unknown[] = [];
  const tuples = rows.map((row) => {
    const placeholders = row.map((value, i) => {
      values.push(value);
      const { cast } = columns[i];
      return cast ? `$${values.length}::${cast}` : `$${values.length}`;
    });
    return `(${placeholders.join(', ')})`;
  });
  const cols = columns.map((c) => `"${c.name}"`).join(', ');
  return db.query(`INSERT INTO "${table}" (${cols}) VALUES ${tuples.join(', ')} ${suffix}`, values);
}

/**
 * Stream a query in batches through a server-side cursor inside one REPEATABLE READ snapshot, so a
 * million-row source is read with flat memory and a single consistent view.
 */
export async function* streamQuery<R extends pg.QueryResultRow>(
  db: Db,
  sql: string,
  params: unknown[],
  batchSize: number,
): AsyncGenerator<R[]> {
  const cursor = `c_${Math.random().toString(36).slice(2)}`;
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try {
    await db.query(`DECLARE ${cursor} NO SCROLL CURSOR FOR ${sql}`, params);
    for (;;) {
      // eslint-disable-next-line no-await-in-loop
      const { rows } = await db.query<R>(`FETCH ${batchSize} FROM ${cursor}`);
      if (!rows.length) break;
      yield rows;
    }
  } finally {
    await db.query('COMMIT').catch(() => undefined);
  }
}
