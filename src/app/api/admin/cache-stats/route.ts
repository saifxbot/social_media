import { NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';
import { getCacheStats, clearAICache } from '@/lib/aiCache';

/**
 * GET /api/admin/cache-stats
 *
 * Returns AI response cache statistics.
 * Requires authentication (admin check can be added).
 */
export async function GET() {
  const [user] = await getServerUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Optional: Add admin role check
  // if (user.role !== 'ADMIN') {
  //   return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  // }

  try {
    const stats = await getCacheStats();

    return NextResponse.json({
      success: true,
      stats,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error fetching cache stats:', error);
    return NextResponse.json(
      {
        error: 'Failed to fetch cache statistics',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}

/**
 * DELETE /api/admin/cache-stats
 *
 * Clears all AI response cache.
 * Requires authentication (admin check can be added).
 */
export async function DELETE() {
  const [user] = await getServerUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Optional: Add admin role check
  // if (user.role !== 'ADMIN') {
  //   return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  // }

  try {
    const deletedCount = await clearAICache();

    return NextResponse.json({
      success: true,
      message: `Cleared ${deletedCount} cached responses`,
      deletedCount,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error clearing cache:', error);
    return NextResponse.json(
      {
        error: 'Failed to clear cache',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
