import type { AdCampaignObjective } from '@prisma/client';
import type { EligibleAdCandidate } from './types';

const OBJECTIVE_WEIGHT: Record<AdCampaignObjective, number> = {
  AWARENESS: 1,
  TRAFFIC: 1.15,
  ENGAGEMENT: 1.1,
};

function targetingSpecificity(candidate: EligibleAdCandidate): number {
  const t = candidate.targeting;
  if (!t) return 0;
  let score = 0;
  if (t.ageMin != null || t.ageMax != null) score += 0.15;
  if (t.genders.length > 0) score += 0.15;
  if (t.locations.length > 0) score += 0.2;
  if (t.interests.length > 0) score += 0.1;
  return score;
}

function pacingFactor(candidate: EligibleAdCandidate): number {
  // No lifetime budget → don't penalize; daily pacing is enforced in eligibility.
  if (candidate.budget <= 0) return 1;
  const spentRatio = candidate.spent / candidate.budget;
  return Math.max(0.2, 1 - spentRatio);
}

function frequencyPenalty(candidate: EligibleAdCandidate): number {
  return 1 / (1 + candidate.recentImpressionsForUser * 0.8);
}

/** Soft engagement boost from CTR + likes + conversions. */
function engagementBoost(candidate: EligibleAdCandidate): number {
  const imps = Math.max(1, candidate.creativeImpressions);
  const ctr = candidate.creativeClicks / imps;
  const likeRate = candidate.creativeLikes / imps;
  const cvr = candidate.creativeConversions / imps;
  return (
    1 +
    Math.min(0.45, ctr * 2.5) +
    Math.min(0.35, likeRate * 3) +
    Math.min(0.5, cvr * 8)
  );
}

/** Rule-based MVP ranker — no ML. Higher score wins. */
export function scoreCandidate(candidate: EligibleAdCandidate): number {
  const base =
    OBJECTIVE_WEIGHT[candidate.objective] *
    (1 + targetingSpecificity(candidate)) *
    pacingFactor(candidate) *
    frequencyPenalty(candidate) *
    engagementBoost(candidate);

  const jitter = 0.85 + Math.random() * 0.3;
  return base * jitter;
}

export function rankCandidates(
  candidates: EligibleAdCandidate[],
  limit: number,
): Array<{ candidate: EligibleAdCandidate; score: number }> {
  return [...candidates]
    .map((candidate) => ({ candidate, score: scoreCandidate(candidate) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(0, limit));
}
