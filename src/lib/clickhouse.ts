import { createClient, type ClickHouseClient } from '@clickhouse/client';

let client: ClickHouseClient | null = null;

function getClickHouseConfig() {
  const url = process.env.CLICKHOUSE_HOST ?? process.env.CLICKHOUSE_URL;

  if (!url) return null;

  return {
    url,
    username: process.env.CLICKHOUSE_USER ?? process.env.CLICKHOUSE_USERNAME ?? 'default',
    password: process.env.CLICKHOUSE_PASSWORD ?? '',
    database: 'analytics',
  };
}

export function getClickHouseClient(): ClickHouseClient | null {
  const config = getClickHouseConfig();

  if (!config) return null;

  if (!client) {
    client = createClient(config);
  }

  return client;
}

export async function queryClickHouse<T extends Record<string, unknown>>(
  query: string,
  params?: Record<string, unknown>,
): Promise<T[]> {
  const ch = getClickHouseClient();

  if (!ch) return [];

  try {
    const result = await ch.query({
      query,
      query_params: params,
      format: 'JSONEachRow',
    });

    return (await result.json()) as T[];
  } catch (error) {
    console.error('[ClickHouse query failed]', error);
    return [];
  }
}

export function isClickHouseConfigured(): boolean {
  return Boolean(process.env.CLICKHOUSE_HOST ?? process.env.CLICKHOUSE_URL);
}
