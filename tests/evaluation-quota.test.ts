import assert from 'node:assert/strict';
import test from 'node:test';
import { claimFreeModelAttempt, DailyFreeQuotaPause } from '../scripts/evaluation-quota.ts';

test('free-model call retries consume the daily allowance without exceeding it', () => {
  const state = { started: 0 };
  claimFreeModelAttempt(state, 2);
  claimFreeModelAttempt(state, 2);
  assert.equal(state.started, 2);
  assert.throws(() => claimFreeModelAttempt(state, 2), DailyFreeQuotaPause);
  assert.equal(state.started, 2);
});

test('a free-model attempt is blocked when the metadata allowance is zero', () => {
  const state = { started: 0 };
  assert.throws(() => claimFreeModelAttempt(state, 0), DailyFreeQuotaPause);
  assert.equal(state.started, 0);
});
