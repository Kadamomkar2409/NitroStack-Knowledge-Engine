# Milestone 6 checkpoint resume

Status as of 2026-12-02: the full real-service evaluation is in progress and paused at the OpenRouter daily free-model allowance. Do not restart preparation or choose a new run ID.

- Run ID: `ca5f4ad2677245b6abb2ee8e`
- Evaluation collection: `m6-ca5f4ad2677245b6abb2ee8e`
- Caller tenant: `m6-ca5f4ad2677245b6abb2ee8e-a`
- Foreign tenant: `m6-ca5f4ad2677245b6abb2ee8e-b`
- Caller credential target: `KnowledgeEngine-MCP-STDIO-Test-ca5f4ad2677245b6abb2ee8e-a`
- Corpus: 8 real docs.nitrostack.ai documents, 141 source chunks; 100 verified labels
- Prepared models: voyage-4 vectors reused; voyage-4-lite and voyage-4-large copies generated in the isolated namespace
- Checkpoints: 45 question/configuration rows complete for voyage-4-lite / Vector and one `semantic-20` retrieval saved for resume. No complete configuration run row exists yet.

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

The previous process ended after 18-second OpenRouter answer timeout; the evaluator now uses a 60-second request timeout and bounded retry spacing. It counts every attempted free-model call, including retries, against the current metadata quota. No 429 was received and no calls were sent after the quota pause.
