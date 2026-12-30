import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/session';
export function POST(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin) return NextResponse.json({error:'Forbidden'},{status:403});
  const response = NextResponse.json({success:true});
  response.cookies.set(SESSION_COOKIE,'',{path:'/',httpOnly:true,sameSite:'strict',secure:request.nextUrl.protocol==='https:' || !!process.env.VERCEL,maxAge:0});
  return response;
}
