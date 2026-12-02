# Milestone 6 checkpoint resume

Status as of 2026-12-02: resumed the existing real-service evaluation after a read-only OpenRouter key-metadata check verified free tier and 50 free-model requests remaining. The evaluator used all 50 allowed attempts and paused itself at the daily cap. Do not restart preparation or choose a new run ID.

- Run ID: `ca5f4ad2677245b6abb2ee8e`
- Evaluation collection: `m6-ca5f4ad2677245b6abb2ee8e`
- Caller tenant: `m6-ca5f4ad2677245b6abb2ee8e-a`
- Foreign tenant: `m6-ca5f4ad2677245b6abb2ee8e-b`
- Caller credential target: `KnowledgeEngine-MCP-STDIO-Test-ca5f4ad2677245b6abb2ee8e-a`
- Corpus: 8 real docs.nitrostack.ai documents, 141 source chunks; 100 verified labels
- Prepared models: voyage-4 vectors reused; voyage-4-lite and voyage-4-large copies generated in the isolated namespace
- Checkpoints: 94 of 100 question/configuration rows are complete for `voyage-4-lite` / Vector; the other six remain resumable. One lifecycle checkpoint is also complete. There is no completed configuration run row yet, so no aggregate metrics are reportable for this resumed pass. One of the six remaining questions has its retrieval cached.

After the next daily free quota reset, first verify that the OpenRouter key metadata reports the free tier and remaining free-model requests. If it cannot be verified, do not run. The evaluator checks the same metadata before sending answer requests and stops at the reported limit. Use the pinned Node 24.22.3 runtime and run:

```powershell
$env:PATH = 'C:\Users\OMKAR\AppData\Local\Programs\node-v24.22.3-win-x64;' + $env:PATH
$env:EVAL_RUN_ID = 'ca5f4ad2677245b6abb2ee8e'
$env:EVAL_COLLECTION = 'm6-ca5f4ad2677245b6abb2ee8e'
$env:EVAL_FOREIGN_TENANT_ID = 'm6-ca5f4ad2677245b6abb2ee8e-b'
$env:EVAL_CREDENTIAL_TARGET = 'KnowledgeEngine-MCP-STDIO-Test-ca5f4ad2677245b6abb2ee8e-a'
npm run evaluate -- --full-approved
```

Resume with these same values after each daily pause. The caller key remains in Windows Credential Manager; neither workspace key is stored in this document. Do not delete the run-owned Atlas tenants, documents, chunks, usage, evaluation questions/checkpoints, or the vault target until all 12 configurations finish and the stored comparison report has been checked. Then clean up only this run's test namespace and generated credential target.

This run made exactly 50 free-model request attempts in the verified daily window, including any retry attempts; it stopped at the reported cap without a 429. The evaluator uses a 60-second request timeout, counts every attempt before dispatch, checkpoints each completed question, and never sends provider calls after the quota pause. Resume only after the read-only key metadata confirms a reset and positive free allowance. Do not repeat already complete checkpoints.

## Retrieval while answers are paused

Use the same runtime, run ID, workspace and environment from the command above. Run one evaluator at a time.

```powershell
npm run evaluate -- --full-approved --retrieval-only
npm run evaluate:report
```

This mode measures 100 labels per configuration on Atlas and Voyage. Positive labels contribute to Recall@10 and nDCG@10. Foreign-workspace labels exercise the leakage check. Latency excludes deliberate provider pacing. Cost uses provider usage and the configured Voyage rates. Each completed configuration has a separate stored retrieval report. Grounded accuracy remains pending for the answer phase.

Older completed answer rows stored combined latency and cost. Retrieval-only mode remeasures those searches once and preserves the original answers. For unanswered rows it saves passages for the ordinary answer evaluator to consume after a verified quota reset. Wait for the retrieval worker to exit before starting the answer worker to keep the shared Voyage request spacing intact.

The original quota-stop count included a lifecycle record. A question-scoped Atlas count verified 94 completed answer rows and one pending retrieval at the start of this phase.

With the same resume variables and pinned Node runtime, run `node --env-file-if-exists=.env.local --import tsx scripts/verify-retrieval.ts` to verify all twelve stored configurations and print the comparison. A partial matrix exits with an error.
