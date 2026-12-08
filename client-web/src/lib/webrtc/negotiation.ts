/**
 * Offer collision ("glare") resolution, after WebRTC's "perfect negotiation"
 * pattern. When two matched people join a room at the same instant, the
 * server tells *both* that the other joined, so both create an offer. Each
 * offer carries a random tie-breaker; on a collision the side with the LOWER
 * number is "polite": it rolls back its own offer and answers the other one,
 * while the higher side ignores the incoming offer and waits for an answer.
 * A random number (not a user id) also works when both tabs share one guest
 * account.
 */
export type OfferDecision = 'accept' | 'ignore';

export function decideIncomingOffer(
  signalingState: RTCSignalingState | undefined,
  myTieBreaker: number,
  theirTieBreaker: number | undefined,
): OfferDecision {
  const collision = signalingState === 'have-local-offer';
  if (!collision) return 'accept';
  // Peers without a tie-breaker (older clients) are treated as lowest.
  const theirs = theirTieBreaker ?? -1;
  return myTieBreaker < theirs ? 'accept' : 'ignore';
}

export function newTieBreaker(): number {
  return Math.random();
}
