import { NextRequest, NextResponse } from 'next/server';
import { mockDB } from '@/lib/mock-db';
import { getUserId } from '@/lib/session';

export async function GET(request: NextRequest) {
  const id = await getUserId(request);
  if (!id) return NextResponse.json({error:'Unauthorized'},{status:401});
  const user = await mockDB.getUserById(id);
  return NextResponse.json({_id:user._id, username:user.username, email:user.email, profile:user.profile, createdAt:user.createdAt},{headers:{'Cache-Control':'no-store'}});
}
