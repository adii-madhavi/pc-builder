import { NextResponse } from 'next/server';

export function GET() {
  return NextResponse.json({ error: 'Forums are not part of this release. Use the public build showcase.' }, { status: 410 });
}
export const POST = GET;
