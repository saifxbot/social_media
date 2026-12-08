// lib/api/withRateLimit.ts
import { NextResponse } from 'next/server';
import { checkRateLimit } from '@/lib/rate-limit/redisLimiter';
import { RateLimitAction } from '@prisma/client';
import { getServerUser } from '@/lib/getServerUser';

type RateLimitOptions = {
  action: RateLimitAction;
  requireUser?: boolean;
};

export function withRateLimit(handler: Function, options: RateLimitOptions) {
  return async (req: Request, context: any) => {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'unknown';
    const ipHash = Buffer.from(ip).toString('base64');

    let userId: string | undefined;

    if (options.requireUser) {
      const [user] = await getServerUser();
      userId = user?.id;

      if (!userId) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
    }

    const rate = await checkRateLimit({
      action: options.action,
      userId,
      ipHash,
    });

    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: 'Too many requests',
          retryAfter: rate.retryAfter,
        },
        { status: 429 },
      );
    }

    return handler(req, context);
  };
}
