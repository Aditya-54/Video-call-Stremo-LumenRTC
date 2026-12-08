import { describe, expect, it } from 'vitest';
import { decideIncomingOffer } from '../negotiation';

describe('decideIncomingOffer (glare resolution)', () => {
  it('accepts an offer when there is no collision', () => {
    expect(decideIncomingOffer('stable', 0.9, 0.1)).toBe('accept');
    expect(decideIncomingOffer(undefined, 0.9, undefined)).toBe('accept');
  });

  it('on a collision exactly one side accepts', () => {
    const a = 0.25;
    const b = 0.75;
    const aDecision = decideIncomingOffer('have-local-offer', a, b);
    const bDecision = decideIncomingOffer('have-local-offer', b, a);
    expect([aDecision, bDecision].sort()).toEqual(['accept', 'ignore']);
    expect(aDecision).toBe('accept'); // lower number is the polite side
  });

  it('treats a peer without a tie-breaker as lowest', () => {
    expect(decideIncomingOffer('have-local-offer', 0.5, undefined)).toBe('ignore');
  });
});
