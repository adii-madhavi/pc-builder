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
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = body?.password;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254 || !username || username.length>60 || typeof password!=='string' || password.length<8 || Buffer.byteLength(password)>72) return NextResponse.json({error:'Enter a valid email, a username of 1-60 characters and a password of at least 8 characters (at most 72 bytes).'}, {status:400});
    // Deployment firewall should additionally limit distributed registrations.
    if (!await consumeAuthAttempt('register',email,5)) return NextResponse.json({error:'Too many registration attempts. Try again later.'},{status:429});
    if (await mockDB.getUserByEmail(email)) return NextResponse.json({error:'User with this email already exists'}, {status:409});
    const user = await mockDB.createUser(username,email,await bcrypt.hash(password,12));
    return createSession(request,{_id:user._id,email:user.email,username:user.username,profile:user.profile,createdAt:user.createdAt});
  } catch(error) {
    if(String(error).includes('UNIQUE constraint failed')) return NextResponse.json({error:'User with this email already exists'},{status:409});
    console.error('[API] Register failed:',error);
    return NextResponse.json({error:'Registration failed'},{status:500});
  }
}
