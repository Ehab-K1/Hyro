// A real Postgres running inside the test process. No server, no network, nothing outside this folder.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)); const root = path.join(here, '../..');
export const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
export async function fresh({ upTo } = {}) {
  const db = new PGlite({ extensions: { pgcrypto } }); await db.exec(read('tests/db/supabase-stubs.sql'));
  for (const f of fs.readdirSync(path.join(root, 'supabase/migrations')).sort()) { if (upTo && f > upTo) break; await db.exec(read('supabase/migrations/' + f)); }
  return db;
}
export async function user(db, email) { await db.query('insert into public.signup_allowlist(email) values ($1)', [email]); return (await db.query('insert into auth.users(email) values ($1) returning id', [email])).rows[0].id; }
export async function as(db, uid, fn) { return db.transaction(async (tx) => { await tx.exec('set local role authenticated'); await tx.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: uid, role: 'authenticated' })]); return fn(tx); }); }

/** Just enough of the Supabase client for the app's own storage code to run unchanged against the test database. */
export function client(db) {
  const id = (s) => { if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw new Error('bad name ' + s); return '"' + s + '"'; };
  const val = (v) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v);
  const types = {};
  const cols = async (t) => (types[t] ??= Object.fromEntries((await db.query("select column_name c, data_type d from information_schema.columns where table_schema='public' and table_name=$1", [t])).rows.map((r) => [r.c, r.d])));
  const enc = (ty, v) => (v === undefined ? null : ty === 'jsonb' ? JSON.stringify(v) : val(v));
  return {
    rpc: async (fn, args) => { try { const k = Object.keys(args); const r = await db.query(`select public.${id(fn)}(${k.map((x, i) => `${id(x)} => $${i + 1}`).join(',')}) as r`, k.map((x) => val(args[x]))); return { data: r.rows[0].r, error: null }; } catch (e) { return { data: null, error: { message: e.message } }; } },
    from(table) {
      const q = { op: 'select', where: [], order: '', limit: '', row: null, one: null, args: [], ret: '*' };
      const p = (v) => { q.args.push(v); return '$' + q.args.length; };
      const api = {
        select(c) { if (q.op === 'select') q.ret = c === '*' || !c ? '*' : c.split(',').map((x) => id(x.trim())).join(','); q.sel = true; return api; },
        insert(r) { q.op = 'insert'; q.row = [r].flat(); return api; }, upsert(r) { q.op = 'upsert'; q.row = [r].flat(); return api; }, update(r) { q.op = 'update'; q.row = r; return api; }, delete() { q.op = 'delete'; return api; },
        eq(c, v) { q.where.push([c, '=', v]); return api; }, neq(c, v) { q.where.push([c, '<>', v]); return api; }, is(c, v) { q.where.push([c, 'is', v]); return api; }, not(c, _o, v) { q.where.push([c, 'is not', v]); return api; },
        order(c, o) { q.order = ` order by ${id(c)}${o?.ascending === false ? ' desc' : ''}`; return api; }, limit(n) { q.limit = ` limit ${+n}`; return api; },
        maybeSingle() { q.one = 'maybe'; return api; }, single() { q.one = 'one'; return api; },
        then(ok, no) { return run().then(ok, no); },
      };
      async function run() {
        try {
          const ty = await cols(table); let sql; const cond = () => (q.where.length ? ' where ' + q.where.map(([c, o, v]) => (v === null ? `${id(c)} ${o} null` : `${id(c)} ${o} ${p(v)}`)).join(' and ') : '');
          if (q.op === 'select') sql = `select ${q.ret} from public.${id(table)}${cond()}${q.order}${q.limit}`;
          else if (q.op === 'delete') sql = `delete from public.${id(table)}${cond()} returning *`;
          else if (q.op === 'update') { const s = Object.keys(q.row).map((c) => `${id(c)}=${p(enc(ty[c], q.row[c]))}`).join(','); sql = `update public.${id(table)} set ${s}${cond()} returning *`; }
          else { const c = Object.keys(q.row[0]); sql = `insert into public.${id(table)}(${c.map(id).join(',')}) values ${q.row.map((r) => `(${c.map((k) => p(enc(ty[k], r[k]))).join(',')})`).join(',')}${q.op === 'upsert' ? ` on conflict (id) do update set ${c.filter((k) => k !== 'id').map((k) => `${id(k)}=excluded.${id(k)}`).join(',')}` : ''} returning *`; }
          const r = await db.query(sql, q.args); return { data: q.one ? r.rows[0] ?? null : r.rows, error: q.one === 'one' && !r.rows.length ? { message: 'no row' } : null };
        } catch (e) { return { data: null, error: { message: e.message } }; }
      }
      return api;
    },
  };
}
