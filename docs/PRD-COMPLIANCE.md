# PRD v1.1 compliance status

Audit date: 2026-12-01. The PRD and `AGENTS.md` remain the sources of truth. Statuses reflect repository behavior plus recorded live evidence; a build alone is not an integration test.

## Functional requirements

| Requirement | Status | Evidence and remaining limit |
|---|---|---|
| FR-1 Ingest Markdown, PDF, HTML, text and documentation URLs | PARTIAL | Real NitroStack URL ingestion passed. Parsers and REST upload paths exist in `backend/core/ingest.ts`; each upload format has not been exercised against the deployed application. |
| FR-2 Configurable chunking and source metadata | IMPLEMENTED AND VERIFIED | `backend/core/chunk.ts`, `tests/core.test.ts`, and real Atlas chunks retain section/page metadata. |
| FR-3 Tenant-scoped chunk schema | IMPLEMENTED AND VERIFIED | `backend/core/ingest.ts`; live Atlas tests asserted tenant, collection, document, version and visibility ownership. |
| FR-4 Pending/indexed/failed status | IMPLEMENTED AND VERIFIED | Pending-to-indexed was observed against both Atlas indexes. `tests/failed-ingestion.live.ts` used a real documentation page and isolated Atlas tenant, forced the configured provider client to fail before network I/O, confirmed the failed row persisted on two retry attempts, and confirmed staged chunks were removed. Actual Voyage network errors/429 persistence remain unverified. |
| FR-5 Update and delete propagation | IMPLEMENTED AND VERIFIED | Real isolated URL re-ingestion changed version/visibility; measured index freshness 7,538 ms, stale-version disappearance 29 ms, and post-delete disappearance 4,120 ms. |
| FR-6 Sensitive-pattern redaction | IMPLEMENTED BUT UNVERIFIED | `REDACT_PATTERNS` is applied to title and text before hashing/embedding in `backend/core/ingest.ts`; no live redaction case was run. |
| FR-7 Idempotent ingestion | IMPLEMENTED AND VERIFIED | Identical re-ingestion was previously verified; failed versions now remain retryable. |
| FR-8 Atlas vector search with prefilters | IMPLEMENTED AND VERIFIED | `indexFilters` and real Atlas vector queries enforced tenant, collection, visibility, version and source type. |
| FR-9 Hybrid lexical/vector retrieval | IMPLEMENTED AND VERIFIED | Milestone 3 live evidence and current Atlas-backed search regression. |
| FR-10 Optional Voyage reranking | IMPLEMENTED AND VERIFIED | Milestone 3 compared both rerankers; candidate configuration is validated. |
| FR-11 ANN and ENN | IMPLEMENTED AND VERIFIED | Milestone 3 live tests covered approximate and exact retrieval. |
| FR-12 Scores and source references | IMPLEMENTED AND VERIFIED | Real MCP/REST results and citations resolved to the owning source and chunk. |
| FR-13 Index freshness/status | IMPLEMENTED AND VERIFIED | `refreshStatus` waits for both lexical and vector visibility; update propagation was measured. |
| FR-14 Authorized evidence only; retrieved text is untrusted | IMPLEMENTED AND VERIFIED | Milestone 5 grounded-answer and prompt-injection evidence; live citations remained workspace-owned. |
| FR-15 Citation maps to document and chunk | IMPLEMENTED AND VERIFIED | Milestone 5 checks and current real OpenRouter answer ownership test. Regression reproduction also confirmed an empty optional MCP model field was rejected before retrieval; it now resolves to the configured default. The post-fix answer generation itself awaits verified Voyage free quota. |
| FR-16 Confidence threshold and abstention | IMPLEMENTED AND VERIFIED | Milestone 5 real-corpus NOT_FOUND and threshold verification. |
| FR-17 Authentication resolves tenant and role | IMPLEMENTED AND VERIFIED | Real HTTP, STDIO and REST tests covered admin and reader identities. |
| FR-18 Tenant and visibility filters inside Atlas | IMPLEMENTED AND VERIFIED | Both Atlas indexes returned zero foreign/private records in live adversarial tests. |
| FR-19 Recheck ownership before responding | IMPLEMENTED AND VERIFIED | Cross-tenant source, result, citation and collection-stat checks passed. |
| FR-20 Fail closed | IMPLEMENTED AND VERIFIED | Missing, invalid, malformed, duplicate and conflicting credentials; foreign sessions; and reader mutations were denied. |
| FR-21 Provider credentials stay server-side | IMPLEMENTED AND VERIFIED | Provider secrets load only in server/job runtimes; workspace keys are never printed in test output. |
| FR-22 Real corpus in evaluation | IMPLEMENTED AND VERIFIED | The 100-question catalogue references real NitroStack documentation; smoke validation resolved labels to current Atlas documents/chunks. |
| FR-23 100–200 labeled question types | IMPLEMENTED AND VERIFIED | 100 questions cover exact, semantic, paraphrase, Spanish/Hindi and cross-tenant adversarial categories; labels were validated against real Atlas chunks. |
| FR-24 Quality, latency, freshness, propagation and cost metrics | PARTIAL | Smoke and live lifecycle metrics are stored/measured. The complete 100-question distribution and all-configuration p50/p95 and cost results do not exist yet. |
| FR-25 Four retrieval modes and three embedding models | PARTIAL | Harness supports all 12 combinations and isolated indexes are prepared by script; a full comparison has not been run. |
| FR-26 Store runs and generate comparison report | PARTIAL | Atlas currently contains two historical/smoke run rows and `evaluate:report` renders them. No complete 12-configuration comparison exists. |
| FR-27 Structured per-request logs | IMPLEMENTED AND VERIFIED | REST logs include route, method, tenant, status, result count, error code and latency; logs contain no credential values. |
| FR-28 Actual provider tokens/cost per tenant | IMPLEMENTED AND VERIFIED | Current live test recorded 2,617 Voyage tokens and 2,032 OpenRouter tokens; OpenRouter reported $0. The test workspace usage rows were removed after verification. |
| FR-29 Rate limits, indexing, latency and spend observability | PARTIAL | Index status, latency and usage are exposed. The evaluator paces Voyage/OpenRouter and checkpoints quota stops. Provider 429 recovery and account-level billing dashboards have not been verified end to end. |

## Milestones

| Milestone | Status | Evidence / remaining acceptance |
|---|---|---|
| 1 Foundation | PASSED | Real Atlas/Voyage ingestion and semantic retrieval in prior verified work. |
| 2 Chunking and index | PASSED | Real corpus metadata and filtered Atlas indexes. |
| 3 Hybrid + rerank | PASSED | Real exact/semantic, hybrid, ANN/ENN and Voyage reranker evidence. |
| 4 MCP and security | PASSED | Real cross-tenant HTTP/STDIO/REST tests; current regression repeated auth, RBAC, session and leakage checks. |
| 5 Answers | PASSED | Real grounded answer, citation, NOT_FOUND, confidence and prompt-injection evidence. |
| 6 Evaluation | PARTIAL | Dataset, resumable harness and smoke reports exist. Full 100-question × 12-configuration run remains pending. |
| 7 Lifecycle and cost | PARTIAL | Real update/delete propagation, usage/cost reporting and failed-state persistence passed. The local Next route handlers used by Collections, Usage and Evaluation were read-tested against Atlas; deployed authenticated workflows, interactive provider-backed Chat/Search and every upload format remain unverified. |
| 8 Release | PARTIAL | README, architecture diagram, handover docs and NitroStudio reconnection checklist exist. The Vercel dashboard requires account sign-in unavailable in the current browser session; NitroCloud deployment and recorded walkthrough remain unverified. |

## Completion measure

23 of 29 functional requirements are currently marked fully implemented and verified (79.3%). Five of eight milestone gates have passed (62.5%). The milestone-based figure is the release completion measure; requirements and milestones overlap, so they are not added together. The PRD Definition of Done is **not met**.

## Next work, in dependency order

1. Obtain authorized read-only Vercel dashboard access and verify the existing projects. Before any deployed function calls, confirm free-tier headroom/billing safety.
2. Verify Voyage organization free-token balance and billing status in its dashboard before resuming Milestone 6. The API exposes no account-wide remaining-free-token field; preserve the existing checkpoints.
3. Resolve the remaining Zod 3 advisory through a compatible upstream NitroStack Core/schema-converter release. Current stable and beta package metadata still require Zod 3; do not force a major override.
4. Verify NitroCloud MCP deployment/access and produce the real recorded walkthrough. Neither is proven by local build or local STDIO tests.
5. Complete the remaining authenticated frontend workflows and upload-format cases after quota/billing safety is confirmed; see [test evidence](TEST-EVIDENCE.md).
