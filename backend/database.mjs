import pg from 'pg'
import dns from 'node:dns'
import { env,prod } from './config.mjs'
import {readFileSync} from 'node:fs'
dns.setDefaultResultOrder('ipv4first')
pg.types.setTypeParser(1082, (x) => x)
const connection = new URL(env.DATABASE_URL)
// Keep the CA configurable for providers that require a custom root (for
// example, an older Supabase setup). Neon uses a publicly trusted certificate
// chain, so forcing the Supabase CA breaks the connection before healthz can
// answer.
const caFile = env.DATABASE_CA_FILE
if (prod) {
  // The URL must not override certificate verification or the application schema.
  connection.search = ''
  if (connection.port === '6543') throw Error('Use a session pooler or direct Postgres connection')
}
export const pool = new pg.Pool({
  connectionString: connection.href,
  max: prod ? 5 : 10,
  connectionTimeoutMillis: 12000,
  ssl: prod
    ? {
        rejectUnauthorized: true,
        ...(caFile ? { ca: readFileSync(caFile, 'utf8') } : {}),
      }
    : undefined,
  onConnect: async client => {
    await client.query("SET TIME ZONE 'Asia/Kolkata'")
    if (prod) await client.query('SET search_path TO gym_private')
  },
})
export const sql =
  (c) =>
  async (q, ...args) =>
    (await c.query(q, args)).rows
export const query = sql(pool)
export async function tx(fn) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    const v = await fn(sql(c))
    await c.query('commit')
    return v
  } catch (e) {
    await c.query('rollback')
    throw e
  } finally {
    c.release()
  }
}
