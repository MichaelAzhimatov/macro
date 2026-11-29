// 5.3 plan-builder — tests for the why lines built from the sessions themselves
import { describe, expect, it } from 'vitest';
import { describePlan } from './why';

describe('describePlan', () => {
  const heavy = { items: [{ tier: 'main', need: 'lower', group: 'legs' }] } as never, light = { items: [{ tier: 'compound', need: 'upper', group: 'back' }] } as never;
  it('says "never on back-to-back days" only when there are two or more heavy lower days', () => {
    expect(describePlan([heavy, light], ['mon', 'thu'])).toContain('The heavy lower-body lifts are on Mon.');
    expect(describePlan([heavy, heavy], ['mon', 'thu'])).toContain('The heavy lower-body lifts are on Mon and Thu, never on back-to-back days.');
    expect(describePlan([heavy, heavy], ['mon', 'tue'])).toContain('The heavy lower-body lifts are on Mon and Tue.');
  });
});
