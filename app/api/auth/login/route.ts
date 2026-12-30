import { NextRequest, NextResponse } from 'next/server';
import { mockDB, consumeAuthAttempt } from '@/lib/mock-db';
import { createSession } from '@/lib/session';
import bcrypt from 'bcryptjs';

export async function POST(request: NextRequest) {
  try {
    const origin = request.headers.get('origin');
    if ((origin && origin !== request.nextUrl.origin) || !request.headers.get('content-type')?.startsWith('application/json')) return NextResponse.json({error:'Forbidden'},{status:403});
    const ip = process.env.VERCEL ? request.headers.get('x-vercel-forwarded-for')?.slice(0,100) || 'unknown' : 'local';
    if (!await consumeAuthAttempt('auth-ip',ip,100)) return NextResponse.json({error:'Too many requests. Try again later.'},{status:429});
    const body = await request.json().catch(()=>null);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = body?.password;
    if (!email || email.length > 254 || typeof password !== 'string' || !password || Buffer.byteLength(password) > 72) return NextResponse.json({error:'Invalid email or password'},{status:400});
    if (!await consumeAuthAttempt('login',email,15)) return NextResponse.json({error:'Too many sign-in attempts. Try again later.'},{status:429});
    const user = await mockDB.getUserByEmail(email);
    if (!user || !await bcrypt.compare(password,user.passwordHash)) return NextResponse.json({error:'Invalid email or password'},{status:401});
    return createSession(request,{_id:user._id,email:user.email,username:user.username,profile:user.profile,createdAt:user.createdAt});
  } catch (error) {
    console.error('[API] Login failed:', error);
    return NextResponse.json({error:'Login failed'},{status:500});
  }
}
