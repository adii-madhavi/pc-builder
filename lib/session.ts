import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { getJWTSecret, mockDB } from './mock-db';

export const SESSION_COOKIE = 'pc_builder_session';
const lifetime = 7 * 24 * 60 * 60;
export async function createSession(request: NextRequest, user: {_id:string; email:string; username:string; profile: unknown; createdAt: unknown}) {
  const token = jwt.sign({ userId: user._id }, await getJWTSecret(), { algorithm: 'HS256', expiresIn: lifetime });
  // Token remains in the response for explicit Bearer API clients; the browser stores only the HttpOnly cookie.
  const response = NextResponse.json({ success:true, token, user });
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly:true, secure:request.nextUrl.protocol === 'https:' || !!process.env.VERCEL,
    sameSite:'strict', path:'/', maxAge:lifetime,
  });
  response.headers.set('Cache-Control','no-store');
  return response;
}
export async function getUserId(request: NextRequest): Promise<string | null> {
  const auth = request.headers.get('authorization');
  const bearer = auth?.startsWith('Bearer ') ? auth.slice(7) : undefined;
  // A cookie-authenticated mutation must originate at this application.
  if (!bearer && !['GET','HEAD','OPTIONS'].includes(request.method)) {
    const origin = request.headers.get('origin');
    if (origin !== request.nextUrl.origin) return null;
  }
  const token = bearer || request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, await getJWTSecret(), { algorithms:['HS256'] });
    if (typeof decoded === 'string' || typeof decoded.userId !== 'string') return null;
    return await mockDB.getUserById(decoded.userId) ? decoded.userId : null;
  } catch { return null; }
}
