import { NextResponse } from 'next/server';

// Reaction counts are not part of the release until per-account reactions are implemented.
export function POST() {
  return NextResponse.json({ error: 'Reactions are not part of this release.' }, { status: 410 });
}
