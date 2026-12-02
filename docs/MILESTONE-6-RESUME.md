# Milestone 6 checkpoint resume

Status as of 2026-12-02: resumed the existing real-service evaluation after a read-only OpenRouter key-metadata check verified free tier and 50 free-model requests remaining. The evaluator used all 50 allowed attempts and paused itself at the daily cap. Do not restart preparation or choose a new run ID.

- Run ID: `ca5f4ad2677245b6abb2ee8e`
- Evaluation collection: `m6-ca5f4ad2677245b6abb2ee8e`
- Caller tenant: `m6-ca5f4ad2677245b6abb2ee8e-a`
- Foreign tenant: `m6-ca5f4ad2677245b6abb2ee8e-b`
- Caller credential target: `KnowledgeEngine-MCP-STDIO-Test-ca5f4ad2677245b6abb2ee8e-a`
- Corpus: 8 real docs.nitrostack.ai documents, 141 source chunks; 100 verified labels
- Prepared models: voyage-4 vectors reused; voyage-4-lite and voyage-4-large copies generated in the isolated namespace
- Checkpoints: 95 of 100 question/configuration rows are complete for `voyage-4-lite` / Vector; the other five remain resumable. One lifecycle checkpoint is also complete. There is no completed configuration run row yet, so no aggregate metrics are reportable for this resumed pass. The earlier `semantic-20` retrieval checkpoint remains preserved.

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
