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

## Supervised retrieval resume

### December 2 worker recovery

Run `ca5f4ad2677245b6abb2ee8e` stopped at 14:48:21 UTC under PID 38032. The retrieval log recorded `provider_unavailable` with application status 502. The original client discarded the underlying exception.

Before resuming, Atlas contained 635 distinct scored model/configuration/question combinations and six completed retrieval aggregates. The last saved question was `semantic-10` in voyage-4 / Hybrid + rerank-3-lite (35/100). Recall, nDCG, p50, p95, average cost and leakage count matched independent calculations for all six stored configurations. The lock was absent, the 94 completed answer rows were present, and the final twelve-configuration comparison had not been generated.

The existing retrieval-only supervisor resumed under PID 24524 and acquired the same run's lock at 15:21:13 UTC. It skips previously scored questions and keeps the configured Voyage pacing and rolling token budget. Its verification phase produces the comparison after all twelve configurations finish.

### Supervisor operation

December 3 verification: PID 4132 acquired the run lock. The previously blocked `semantic-11` rerank input had a byte estimate of 10,472 and a model-tokenizer count of 2,541 including margin. With the full rolling window reserved, Atlas saved its retrieval score at 14:39:09 UTC, advancing from 635 to 636. Six configurations had stored reports. All 94 completed answer rows retained the same content digest across recovery.

On December 2 at 15:21:49 UTC, PID 24524 exited with `provider_unavailable` (502) before saving a new score. Its lock was released. On December 3 PID 18284 repeated the stop at the same question after a successful embedding. Investigation found that the provider client could also wrap a local byte-budget rejection as a transport 502. The earlier logs contain no underlying network exception or upstream HTTP status.

Retrieval now backs off for 30, 60 and then 120 seconds on successive transient Voyage failures, honoring longer provider delays. Persistent transport errors or HTTP 502/503/504 end the individual provider call after at most four sends. Each send re-enters the Voyage queue and reserves its token budget. The retrieval-only phase blocks OpenRouter.

For a rerank request whose UTF-8 byte estimate exceeds 10,000, the evaluator counts the unchanged inputs using Voyage's published tokenizer for the selected model. It counts the repeated query plus a per-pair margin. If the count fits, it reserves the entire 10,000-token rolling window. A missing tokenizer or over-budget input stops the run explicitly. [Voyage tokenization](https://docs.voyageai.com/docs/tokenization)

On this checkout set `$env:EVAL_TOKENIZER_PYTHON = (Resolve-Path 'node_modules/.cache/m6-tokenizer/Scripts/python.exe').Path` before launching. The isolated Python environment uses `tokenizers==0.22.2`. To recreate it after a clean install, use `python -m venv node_modules/.cache/m6-tokenizer` and that interpreter's `-m pip install tokenizers==0.22.2`. The helper downloads public tokenizer files at pinned model revisions on first use. Once both are cached, `HF_HUB_OFFLINE=1` supports offline counting. No provider key is required for counting.

With the resume variables above and Node 24.22.3 on PATH, the dedicated entry point is `node --env-file-if-exists=.env.local --import tsx scripts/resume-retrieval.ts`. The current run uses a hidden Windows process with the repository as its working directory. Use its PID and the ignored run-specific worker log to check its state. Starting the entry point while it is active is unnecessary.

Both evaluator phases acquire an Atlas lock in the isolated checkpoint collection. Existing retrieval scores are skipped and cached passages are reused. The retrieval phase reserves a conservative rolling token allowance as well as spacing Voyage requests. If the worker terminates abruptly, its lock can remain. Investigate the recorded phase, process ownership and last persisted checkpoint before considering recovery. A timeout or an old lock timestamp alone does not establish that the owner has stopped.

After retrieval the same process runs the read-only twelve-configuration verifier, writes the comparison report and records the verified result in the evidence and compliance documents. A failed phase ends the process. No automatic restart or grounded-answer phase is scheduled.
