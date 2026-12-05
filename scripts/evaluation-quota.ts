import { AppError } from '../backend/core/db.ts';

// The provider client preserves AppError. A quota pause must survive the
// transport boundary, including when a retry consumes the last free attempt.
export class DailyFreeQuotaPause extends AppError {
  constructor() { super(429, 'evaluation_quota_pause', 'OpenRouter free-model daily allowance exhausted.'); }
}

export function claimFreeModelAttempt(state: { started: number }, limit: number) {
  if (state.started >= limit) throw new DailyFreeQuotaPause();
  state.started++;
}
