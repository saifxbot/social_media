import fs from 'fs';
import path from 'path';

/** Outcome counters every entity reports; steps add their own informational keys. */
const OUTCOMES = ['inserted', 'updated', 'linked', 'baselined', 'skipped', 'failed'] as const;

type Counters = Record<string, number>;

/**
 * Migration log: counters per entity, one JSON line per failed record and per path update, and a
 * report.json at the end, all under scripts/.cache/hostbrr-migration/<run>/ (git-ignored).
 */
export class Report {
  readonly dir: string;

  readonly sections: Record<string, unknown> = {};

  private counters = new Map<string, Counters>();

  private failures: fs.WriteStream;

  private pathUpdates: fs.WriteStream;

  constructor(mode: 'dry-run' | 'apply') {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    this.dir = path.resolve('scripts/.cache/hostbrr-migration', `${stamp}-${mode}`);
    fs.mkdirSync(this.dir, { recursive: true });
    this.failures = fs.createWriteStream(path.join(this.dir, 'failures.jsonl'));
    this.pathUpdates = fs.createWriteStream(path.join(this.dir, 'path-updates.jsonl'));
  }

  entity(name: string): Counters {
    let c = this.counters.get(name);
    if (!c) {
      c = Object.fromEntries(OUTCOMES.map((k) => [k, 0]));
      this.counters.set(name, c);
    }
    return c;
  }

  bump(entity: string, key: string, by = 1): void {
    const c = this.entity(entity);
    c[key] = (c[key] ?? 0) + by;
  }

  fail(entity: string, record: Record<string, unknown>, err: unknown): void {
    this.bump(entity, 'failed');
    const message = err instanceof Error ? err.message : String(err);
    this.failures.write(`${JSON.stringify({ entity, ...record, error: message })}\n`);
    if (this.entity(entity).failed <= 5) console.warn(`  [${entity}] failed ${JSON.stringify(record)}: ${message}`);
  }

  pathUpdate(record: Record<string, unknown>): void {
    this.pathUpdates.write(`${JSON.stringify(record)}\n`);
  }

  get totalFailed(): number {
    return [...this.counters.values()].reduce((sum, c) => sum + (c.failed ?? 0), 0);
  }

  printEntity(name: string): void {
    const c = this.entity(name);
    const parts = Object.entries(c)
      .filter(([k, v]) => OUTCOMES.includes(k as (typeof OUTCOMES)[number]) || v)
      .map(([k, v]) => `${k}=${v}`);
    console.log(`  ${name}: ${parts.join(' ')}`);
  }

  async close(): Promise<string> {
    await Promise.all(
      [this.failures, this.pathUpdates].map(
        (stream) =>
          new Promise<void>((resolve) => {
            stream.end(resolve);
          }),
      ),
    );
    const file = path.join(this.dir, 'report.json');
    fs.writeFileSync(file, JSON.stringify({ entities: Object.fromEntries(this.counters), ...this.sections }, null, 2));
    return file;
  }
}
