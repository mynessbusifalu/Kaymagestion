import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function isTransientConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { message?: string; code?: string };
  const msg = e.message ?? '';
  const code = e.code ?? '';
  return (
    msg.includes('Connection terminated unexpectedly') ||
    msg.includes('Client has encountered a connection error') ||
    code === 'ECONNRESET' ||
    code === 'EPIPE' ||
    code === 'ETIMEDOUT' ||
    code === '57P01' ||
    code === '57P02' ||
    code === '57P03'
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    const pool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 20000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      allowExitOnIdle: true,
    });

    pool.on('connect', (client) => {
      client.on('error', (err) => {
        if (!isTransientConnectionError(err)) {
          console.warn('SQL client notice:', err.message);
        }
      });
    });

    pool.on('error', (err) => {
      if (!isTransientConnectionError(err)) {
        console.warn('SQL pool idle client notice:', err.message);
      }
    });

    const rawQuery = pool.query.bind(pool) as (...args: unknown[]) => Promise<unknown>;
    pool.query = (async (...args: unknown[]) => {
      try {
        return await rawQuery(...args);
      } catch (err) {
        if (isTransientConnectionError(err)) {
          return await rawQuery(...args);
        }
        throw err;
      }
    }) as typeof pool.query;

    global._postgresPool = pool;
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
