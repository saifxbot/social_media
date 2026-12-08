import type { EligibleAdCandidate } from './types';

/**
 * Simplified second-price auction.
 * Rank score = bid * relevance (engagement/objective score already in candidate.score prelude).
 * Winner pays min(bid, secondBid + 0.01) conceptually; we return clearingPrice for logging.
 */
export function runSecondPriceAuction(
  scored: Array<{ candidate: EligibleAdCandidate; score: number }>,
  limit: number,
): Array<{ candidate: EligibleAdCandidate; score: number; clearingPrice: number; bid: number }> {
  if (scored.length === 0) return [];

  const withAuctionScore = scored.map(({ candidate, score }) => {
    const bid = Math.max(0.01, candidate.bidAmount || 0.01);
    const relevance = Math.max(0.05, score);
    return {
      candidate,
      score,
      bid,
      auctionScore: bid * relevance,
    };
  });

  withAuctionScore.sort((a, b) => b.auctionScore - a.auctionScore);

  const winners = withAuctionScore.slice(0, Math.max(0, limit));
  return winners.map((w, index) => {
    const next = withAuctionScore[index + 1];
    const clearingPrice = next
      ? Math.min(w.bid, Number((next.auctionScore / Math.max(0.05, w.score) + 0.01).toFixed(4)))
      : Number((w.bid * 0.5).toFixed(4));
    return {
      candidate: w.candidate,
      score: w.auctionScore,
      bid: w.bid,
      clearingPrice: Math.max(0.01, clearingPrice),
    };
  });
}

/** Even pacing: throttle when spend ratio runs ahead of time ratio. */
export function passesEvenPacing(params: {
  pacingType: 'STANDARD' | 'EVEN';
  spent: number;
  budget: number;
  dailyBudget: number;
  startDate: Date;
  endDate: Date | null;
  now?: Date;
}): boolean {
  if (params.pacingType !== 'EVEN') return true;
  const now = params.now ?? new Date();
  const start = params.startDate.getTime();
  const end = (params.endDate ?? new Date(start + 7 * 24 * 60 * 60 * 1000)).getTime();
  if (end <= start) return true;

  const elapsed = Math.min(1, Math.max(0, (now.getTime() - start) / (end - start)));
  // Allow a small lead so delivery doesn't stall early.
  const allowedSpendRatio = Math.min(1, elapsed + 0.08);
  const spendRatio = params.budget > 0 ? params.spent / params.budget : 0;
  if (spendRatio > allowedSpendRatio) return false;

  // Soft daily check: if we somehow track only campaign spent, skip daily.
  return true;
}

export function passesDaypart(daypartHours: number[], now = new Date()): boolean {
  if (!daypartHours.length) return true;
  const hour = now.getHours();
  return daypartHours.includes(hour);
}
