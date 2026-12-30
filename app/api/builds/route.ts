import { buildInput } from '@/lib/build-input';
import { getUserId } from '@/lib/session';
import { NextRequest, NextResponse } from 'next/server';
import { mockDB } from '@/lib/mock-db';



export async function GET(request: NextRequest) {
  try {
    const userId = await getUserId(request);

    if (!userId) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Using mockDB
    const builds = await mockDB.getUserBuilds(userId);

    return NextResponse.json({
      success: true,
      data: builds,
    });
  } catch (error) {
    console.error('[API] Get builds error:', error);
    return NextResponse.json(
      { error: 'Failed to get builds' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getUserId(request);

    if (!userId) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    let data;
    try { data = buildInput(await request.json()); }
    catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid build' }, { status: 400 }); }
    const build = await mockDB.createBuild(userId, data);

    return NextResponse.json({
      success: true,
      data: build,
    });
  } catch (error) {
    console.error('[API] Create build error:', error);
    return NextResponse.json(
      { error: 'Failed to create build' },
      { status: 500 }
    );
  }
}
