import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { NextResponse } from 'next/server';

/**
 * Жив ли сервер и какая версия на нём — короткий хеш коммита из GitHub.
 * По нему видно, доехало ли автообновление (scripts/auto-update.sh).
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  const version = process.env.APP_VERSION ?? 'dev';
  const headers = { 'Cache-Control': 'no-store' };
  try {
    await db.execute(sql`SELECT 1 FROM parents, sleeps, login_sessions, parent_logins LIMIT 0`);
    return NextResponse.json({ok:true, database:true, version}, {headers});
  } catch {
    return NextResponse.json({ok:false, database:false, version}, {status:503, headers});
  }
}
