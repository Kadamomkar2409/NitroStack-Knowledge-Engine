# PRD v1.1 compliance status

Audit date: 2026-12-02. The PRD and `AGENTS.md` remain the sources of truth. Statuses reflect repository behavior plus recorded live evidence; a build alone is not an integration test.

## Functional requirements

| Requirement | Status | Evidence and remaining limit |
|---|---|---|
| FR-1 Ingest Markdown, PDF, HTML, text and documentation URLs | PARTIAL | Real NitroStack URL ingestion passed. Parsers and REST upload paths exist in `backend/core/ingest.ts`; each upload format has not been exercised against the deployed application. |
| FR-2 Configurable chunking and source metadata | IMPLEMENTED AND VERIFIED | `backend/core/chunk.ts`, `tests/core.test.ts`, and real Atlas chunks retain section/page metadata. |
| FR-3 Tenant-scoped chunk schema | IMPLEMENTED AND VERIFIED | `backend/core/ingest.ts`; live Atlas tests asserted tenant, collection, document, version and visibility ownership. |
| FR-4 Pending/indexed/failed status | IMPLEMENTED AND VERIFIED | `tests/failed-ingestion.live.ts` used a real NitroStack page and isolated Atlas tenant: two missing-provider-key attempts persisted `failed` with no chunks; restoring the real Voyage key then indexed 19 chunks, recorded 457 provider tokens, and an identical re-ingest created no duplicates. The test removed only its own tenant/documents/chunks/usage. Provider 429 persistence remains unverified. |
| FR-5 Update and delete propagation | IMPLEMENTED AND VERIFIED | Real isolated URL re-ingestion changed version/visibility; measured index freshness 7,538 ms, stale-version disappearance 29 ms, and post-delete disappearance 4,120 ms. |
| FR-6 Sensitive-pattern redaction | IMPLEMENTED AND VERIFIED | `tests/redaction.live.ts` ingested a real NitroStack docs page in an isolated workspace with a process-local pattern; it verified the title and all 11 stored chunks were redacted before embedding and both Atlas indexes reached `indexed`. Real Voyage usage was 785 tokens. The test removed its own records. |
| FR-7 Idempotent ingestion | IMPLEMENTED AND VERIFIED | Identical re-ingestion was previously verified; failed versions now remain retryable. |
| FR-8 Atlas vector search with prefilters | IMPLEMENTED AND VERIFIED | `indexFilters` and real Atlas vector queries enforced tenant, collection, visibility, version and source type. |
| FR-9 Hybrid lexical/vector retrieval | IMPLEMENTED AND VERIFIED | Milestone 3 live evidence and current Atlas-backed search regression. |
| FR-10 Optional Voyage reranking | IMPLEMENTED AND VERIFIED | Milestone 3 compared both rerankers; candidate configuration is validated. |
| FR-11 ANN and ENN | IMPLEMENTED AND VERIFIED | Milestone 3 live tests covered approximate and exact retrieval. |
| FR-12 Scores and source references | IMPLEMENTED AND VERIFIED | Real MCP/REST results and citations resolved to the owning source and chunk. |
| FR-13 Index freshness/status | IMPLEMENTED AND VERIFIED | `refreshStatus` waits for both lexical and vector visibility; update propagation was measured. |
| FR-14 Authorized evidence only; retrieved text is untrusted | IMPLEMENTED AND VERIFIED | Milestone 5 grounded-answer and prompt-injection evidence; live citations remained workspace-owned. |
| FR-15 Citation maps to document and chunk | IMPLEMENTED AND VERIFIED | NitroStudio Desktop v1.4.22 executed `answer_question` through the existing STDIO project on Node 24.22.3 after the latest build. With optional fields left blank, a real `nitrostack-docs` answer returned source citations in 5,149 ms; reported usage was 10 Voyage tokens and 1,039 tokens from the OpenRouter `:free` model. |
| FR-16 Confidence threshold and abstention | IMPLEMENTED AND VERIFIED | Milestone 5 real-corpus NOT_FOUND and threshold verification. |
| FR-17 Authentication resolves tenant and role | IMPLEMENTED AND VERIFIED | Real HTTP, STDIO and REST tests covered admin and reader identities. |
| FR-18 Tenant and visibility filters inside Atlas | IMPLEMENTED AND VERIFIED | Both Atlas indexes returned zero foreign/private records in live adversarial tests. |
| FR-19 Recheck ownership before responding | IMPLEMENTED AND VERIFIED | Cross-tenant source, result, citation and collection-stat checks passed. |
| FR-20 Fail closed | IMPLEMENTED AND VERIFIED | Missing, invalid, malformed, duplicate and conflicting credentials; foreign sessions; and reader mutations were denied. |
| FR-21 Provider credentials stay server-side | IMPLEMENTED AND VERIFIED | Provider secrets load only in server/job runtimes; workspace keys are never printed in test output. |
| FR-22 Real corpus in evaluation | IMPLEMENTED AND VERIFIED | The 100-question catalogue references real NitroStack documentation; smoke validation resolved labels to current Atlas documents/chunks. |
| FR-23 100–200 labeled question types | IMPLEMENTED AND VERIFIED | 100 questions cover exact, semantic, paraphrase, Spanish/Hindi and cross-tenant adversarial categories; labels were validated against real Atlas chunks. |
| FR-24 Quality, latency, freshness, propagation and cost metrics | PARTIAL | The real 100-label dataset and three-model isolated corpus are prepared. The active run has 94/100 complete checkpoints in `voyage-4-lite` / Vector and paused at the verified 50-attempt daily free-model cap; no complete-configuration p50/p95 or cost row is yet reportable. Prior lifecycle freshness/propagation measurements remain valid. |
| FR-25 Four retrieval modes and three embedding models | PARTIAL | Three model copies are prepared in the run-owned namespace; the 12-way matrix is supported. The run has started only `voyage-4-lite` with vector-only retrieval and is paused at the OpenRouter daily free limit. |
| FR-26 Store runs and generate comparison report | PARTIAL | The report reads the two existing historical/smoke rows. Current question retrievals and completed scores are checkpointed in Atlas for resume; a comparison run row is written only when a 100-question configuration finishes. |
| FR-27 Structured per-request logs | IMPLEMENTED AND VERIFIED | REST logs include route, method, tenant, status, result count, error code and latency; logs contain no credential values. |
| FR-28 Actual provider tokens/cost per tenant | IMPLEMENTED AND VERIFIED | Current live test recorded 2,617 Voyage tokens and 2,032 OpenRouter tokens; OpenRouter reported $0. The test workspace usage rows were removed after verification. |
| FR-29 Rate limits, indexing, latency and spend observability | PARTIAL | The evaluator spaces Voyage calls by at least 22 seconds, paces free OpenRouter calls, checks current free-call metadata, counts failed/retried attempts against the cap, checkpoints, and stopped at the daily allowance without a 429. Atlas Free Usage balances were confirmed by the user; provider 429 recovery is still unverified. |

## Milestones

| Milestone | Status | Evidence / remaining acceptance |
|---|---|---|
| 1 Foundation | PASSED | Real Atlas/Voyage ingestion and semantic retrieval in prior verified work. |
| 2 Chunking and index | PASSED | Real corpus metadata and filtered Atlas indexes. |
| 3 Hybrid + rerank | PASSED | Real exact/semantic, hybrid, ANN/ENN and Voyage reranker evidence. |
| 4 MCP and security | PASSED | Real cross-tenant HTTP/STDIO/REST tests; current regression repeated auth, RBAC, session and leakage checks. |
| 5 Answers | PASSED | Real grounded answer, citation, NOT_FOUND, confidence and prompt-injection evidence. |
| 6 Evaluation | PARTIAL | All 100 labels resolve against 8 real docs/141 source chunks; isolated copies for voyage-4, voyage-4-lite and voyage-4-large are prepared using existing indexes. Run `ca5f4ad2677245b6abb2ee8e` has 94/100 complete vector-only/voyage-4-lite checkpoints and a prior retrieval checkpoint; it paused after exactly 50 free-model attempts. The 12-configuration acceptance is not met. |
| 7 Lifecycle and cost | PARTIAL | Real update/delete propagation, usage/cost reporting, failed-state retries, successful provider recovery, idempotency, and live title/body redaction passed. NitroStudio answered through STDIO. Local authenticated frontend route reads passed; deployed authenticated workflows and all real upload formats remain unverified. |
| 8 Release | PARTIAL | Setup/architecture/adoption docs and a real NitroStudio answer test are present. The Vercel CLI is absent and account sign-in is unavailable; NitroCloud deployment and a recorded walkthrough remain unverified. |

## Completion measure

24 of 29 functional requirements are currently marked fully implemented and verified (82.8%). Five of eight milestone gates have passed (62.5%). The milestone-based figure is the release completion measure; requirements and milestones overlap, so they are not added together. The PRD Definition of Done is **not met**.

## Next work, in dependency order

1. After the next OpenRouter free quota reset, resume run `ca5f4ad2677245b6abb2ee8e` with the same workspace/collection values documented in [test evidence](TEST-EVIDENCE.md); do not delete its workspaces, credentials, or checkpoints.
2. Obtain authorized read-only Vercel dashboard access for both existing projects. Confirm free function headroom before authenticated deployed API calls.
3. Resolve the Zod 3 advisory through a compatible upstream NitroStack Core release; current stable/beta metadata still require Zod 3. Do not force a major override.
4. Verify NitroCloud MCP deployment and record the actual walkthrough after deployed workflows pass.
5. Exercise remaining real upload formats and deployed frontend workflows only after their source files and free platform headroom are verified.

Retrieval verification for run `ca5f4ad2677245b6abb2ee8e` passed on 2026-12-04T13:46:59.223Z. All 1,200 question scores and twelve stored retrieval aggregates passed the run verifier, including zero cross-tenant leakage flags. FR-25 retrieval comparison is verified. The grounded-answer phase has a separate gate. [Comparison](MILESTONE-6-RETRIEVAL.md)
