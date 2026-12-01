export class DailyFreeQuotaPause extends Error {
  constructor() { super('OpenRouter free-model daily allowance exhausted.'); }
}

export function claimFreeModelAttempt(state: { started: number }, limit: number) {
  if (state.started >= limit) throw new DailyFreeQuotaPause();
  state.started++;
}
