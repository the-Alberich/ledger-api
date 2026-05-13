import { describe, expect, it } from 'vitest';
import { applyEntry, isBalanced } from '../src/engine/ledger.js';

describe('applyEntry', () => {
  // All four cases from the spec table (amounts in cents)
  it('debit account + debit entry: increases balance', () => {
    expect(applyEntry('debit', 'debit', 0, 10000)).toBe(10000);
  });

  it('credit account + credit entry: increases balance', () => {
    expect(applyEntry('credit', 'credit', 0, 10000)).toBe(10000);
  });

  it('debit account + credit entry: decreases balance', () => {
    expect(applyEntry('debit', 'credit', 10000, 10000)).toBe(0);
  });

  it('credit account + debit entry: decreases balance', () => {
    expect(applyEntry('credit', 'debit', 10000, 10000)).toBe(0);
  });

  it('handles non-zero starting balances', () => {
    expect(applyEntry('debit', 'debit', 25000, 7500)).toBe(32500);
    expect(applyEntry('credit', 'debit', 25000, 7500)).toBe(17500);
  });
});

describe('isBalanced', () => {
  it('returns true when debits equal credits', () => {
    expect(
      isBalanced([
        { direction: 'debit', amount: 10000 },
        { direction: 'credit', amount: 10000 },
      ]),
    ).toBe(true);
  });

  it('returns false when debits do not equal credits', () => {
    expect(
      isBalanced([
        { direction: 'debit', amount: 10000 },
        { direction: 'credit', amount: 5000 },
      ]),
    ).toBe(false);
  });

  it('handles multi-entry transactions', () => {
    expect(
      isBalanced([
        { direction: 'debit', amount: 10000 },
        { direction: 'debit', amount: 5000 },
        { direction: 'credit', amount: 15000 },
      ]),
    ).toBe(true);
  });

  it('returns false when only one side has entries', () => {
    expect(isBalanced([{ direction: 'debit', amount: 10000 }])).toBe(false);
  });

  it('handles sub-dollar cent amounts exactly (float would fail)', () => {
    // In floating-point: 0.10 + 0.20 = 0.30000000000000004, not 0.30.
    // isBalanced would return false for a valid transaction without integer cents.
    // With cents (10 + 20 = 30): exact integer equality holds.
    expect(
      isBalanced([
        { direction: 'debit', amount: 10 },   // $0.10
        { direction: 'debit', amount: 20 },   // $0.20
        { direction: 'credit', amount: 30 },  // $0.30
      ]),
    ).toBe(true);
  });
});
