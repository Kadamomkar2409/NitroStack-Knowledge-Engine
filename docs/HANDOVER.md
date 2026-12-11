# NitroStack Knowledge Engine — master handover

Updated December 11, 2026. **Start at [IN PROGRESS](#7-in-progress).** Milestone 6 is **complete, results reported, failures under root-cause analysis** (all **100/100 selected answers checkpointed**, worker lock released). A separate set of 94 historical answer checkpoints is preserved. Combining those scores would invalidate the comparison.

## 1. Project overview

A tenant-scoped retrieval and cited-answer service for real NitroStack documentation. A Next.js workspace and seven MCP tools call the same TypeScript core. The [original PRD](../PRD%20NitroStack%20Knowledge%20Engine.md) defines acceptance and the [project rules](../AGENTS.md) govern execution. Milestones 1–5 passed their functional gates on real services. Milestone 6 is complete, results reported, failures under root-cause analysis. M7 has a plan. M8 has isolated release preparation.

Done for the project means eight accepted milestones, measured retrieval and answer quality, zero cross-tenant exposure in tests, verified deployed frontend/API/MCP health, maintained setup and architecture docs, and a recording of the real system answering with citations. No mentor-defined numerical targets; Milestone 6 is reported as measured results only.

## 2. Tech stack

| Layer | Implementation |
|---|---|
| Runtime and tooling | TypeScript, npm lockfiles, Node 24; Windows verification used 24.22.3 per `.node-version`. The patched resolver matters for Atlas SRV lookups. |
| UI and API | React/Next.js; Node Fetch API handlers and MongoDB Node driver. Root and standalone backend have separate package manifests. |
| Retrieval and answers | Atlas Search and Vector Search, externally generated Voyage embeddings, optional Voyage reranker, OpenRouter generation and semantic claim review. |
| MCP | NitroStack Core and MCP SDK; authenticated HTTP and Windows vault-backed STDIO for NitroStudio. |
| Hosting | Vercel frontend and backend projects; NitroCloud is the intended MCP host. Evaluation and bulk crawling run separately. |

## 3. Folder structure

| Path | Responsibility |
|---|---|
| `app/`, `app/api/[...route]/route.ts`, `next.config.ts` | Five workspace views, Next API adapter and optional same-origin proxy. |
| `backend/api/dispatch.ts`, `backend/core/`, `backend/vercel.json` | Standalone API adapter, shared services and backend packaging. |
| `mcp/`, `tsconfig.mcp.json` | MCP tools, server and launchers; compilation emits `dist/mcp/`. |
| `scripts/`, `eval/milestone-6-questions.json` | Setup, crawl, retrieval verification, historical and selected evaluation workers, and frozen question labels. |
| `tests/`, `docs/` | Pure logic tests, real-service regressions, run evidence and operating procedures. |
| Root PRD, project-plan workbook, `package.json`, `vercel.json` | Original specification and planning material, executable commands and frontend deployment configuration. |

## 4. How to run locally

Use the original checkout for this benchmark, with its approved Atlas identity and Windows vault. For a new development checkout, install from the lockfile, then provision developer-specific configuration through the secure channel. The full-service setup and crawl **write** to Atlas and can consume provider quota; reserve them for a newly approved workspace. The existing benchmark already has its tenant, indexes, corpus and labels.

```powershell
node --version
npm ci
npm test
npm run check
npm run lint
npm run build
```

Start the web app with `npm run dev:web`. In a second terminal start MCP HTTP with `npm run dev -- --port 3001`. For a built checkout use `npm run start:web` for Next and `npm start -- --port 3001` for MCP. An explicit second port avoids the production defaults colliding. For STDIO, build with `npm run build:mcp`, configure NitroStudio to launch Node on `dist/mcp/stdio.js` with the repo as working directory, and provision the documented Windows Generic Credential securely. For **new, approved** development data, `npm run setup` creates indexes and an admin workspace key; `npm run crawl` ingests the real docs. See [setup and STDIO details](../README.md) and [adoption notes](ARCHITECTURE-AND-ADOPTION.md).

**Environment variable names.** Actual values belong in approved local secret files, platform secret stores or the vault. Never open, print, copy or commit the secret files. [.env.example](../.env.example) is the names-only template.

| Purpose | Names |
|---|---|
| Atlas and providers | `MONGODB_URI`, `MONGODB_DB`, `VOYAGE_API_KEY`, `VOYAGE_API_BASE`, `OPENROUTER_API_KEY`, `LLM_MODEL`, `LLM_MODELS` |
| Retrieval and ingestion | `EMBEDDING_MODEL`, `RERANK_MODEL`, `DEFAULT_TOP_K`, `RERANK_CANDIDATES`, `CONFIDENCE_THRESHOLD`, `CHUNK_SIZE`, `CHUNK_OVERLAP`, `REDACT_PATTERNS` |
| Routing, MCP and crawl | `BACKEND_URL`, `MCP_PORT`, `MCP_SERVER_PORT`, `PORT`, `NODE_ENV`, `NITROSTACK_TENANT_API_KEY`, `CRAWL_LIMIT`, `CRAWL_DELAY_MS`; isolated release branch adds `MCP_HOST`. |
| Historical jobs and tests | `EVAL_RUN_ID`, `EVAL_COLLECTION`, `EVAL_CONFIG`, `EVAL_CREDENTIAL_TARGET`, `EVAL_FOREIGN_TENANT_ID`, `EVAL_DELAY_MS`, `EVAL_EMBEDDING_MODELS`, `EVAL_TOKENIZER_PYTHON`, `MCP_SECURITY_PORT`. Use the explicit selector in §7 for the current job. |

## 5. Architecture, schema and decisions

**Request flow.** Browser → same-origin REST → Next adapter or configured backend proxy → shared HTTP handler → authenticated identity. MCP HTTP/STDIO → authenticated tool → same shared core. Ingestion parses/redacts real content, chunks by heading/page, embeds in batches, stages versioned chunks and publishes the active document version. Search embeds the question, prefilters Atlas by tenant/role and metadata, fuses lexical and vector ranks for hybrid mode, rechecks visible active documents, and optionally reranks. Answers use bounded authorized passages, language and scope checks, source-verified quotations and semantic review. Weak or unsupported evidence yields abstention. [Diagram and design](ARCHITECTURE-AND-ADOPTION.md)

| Atlas collection | Principal fields and ownership |
|---|---|
| `tenants` | `tenantId`, unique SHA-256 `apiKeyHash`, roles, creation time. Server resolves identity from the hash. |
| `documents` | Stable source-derived ID, tenant, collection, source, type, embedding model, active version, visibility, checksum, chunk count, status and timestamps. |
| `chunks` | Version/ordinal ID, document, tenant, collection, visibility, version, section/page, text, title, embedding model, vector and timestamps. Status and full source metadata come from the owning document. |
| `usage` | Tenant, operation, provider, model, returned token count, reported or estimated cost, timestamp. Missing usage can be null. |
| `eval_questions` | Tenant/run/model/question ID, question type, expected tenant and verified document/chunk/source references. |
| `eval_checkpoints` | Run-scoped retrieval measurements and cached evidence, historical or selected answers, citations, manifest, review decisions and worker locks. Selected rows link to the source retrieval checkpoint. |
| `eval_runs` | Timestamped tenant-scoped configuration summaries and metrics used by the evaluation dashboard. Final selected answer aggregate is pending. |

The setup script defines a 1,024-dimensional cosine vector index and a lexical index on chunks, with tenant, collection, visibility, version, source type and embedding model filters. Reuse the existing indexes. Project rules record all three Atlas M0 search/vector slots occupied, including the sample database.

**Decisions to carry forward.**

- The approved M6 design compares **12 retrieval configurations** across 100 questions; the selected answer evaluation uses **one** configuration across the same 100. The PRD calls for a retrieval comparison. Running the answer model 1,200 times would spend quota without being required for that comparison. Keep policy versions and scoring denominators distinct.
- Freeze reviewed-claims-v4.1. Accept both validated JSON envelopes; tolerate harmless prose whitespace while checking the original quotation. Keep code, attribution, default/example distinctions, language and tenant checks strict. Independently grade released claims; an automated approval or authorized citation alone does not establish support.
- Use cached retrieval only after current tenant, visibility, version and text checks. The selected worker pins code and labels, counts dispatches including retries, reserves room for generation and review, and pauses on quota. Provider metadata can lag dispatches. On December 8 the dispatch budget had one left when the provider displayed five.
- **PRD-vs-implementation divergences:** The PRD names `docs.nitrostack.com` and describes Atlas Automated Embedding; the implementation allowlists `docs.nitrostack.ai` and uses external Voyage embeddings. The project owner (Omkar) decided to continue with `docs.nitrostack.ai` and keep external Voyage embeddings (not Atlas Automated Embedding), confirmed by mentor. Do not change the crawler domain, embedding setup, or running corpus.
- Owner-reported Preview setup progressed beyond the old release checklist: isolated database `nitrostack_knowledge_preview`, tenant `nitrostack-preview`, read-only role, and Preview entries for `MONGODB_URI`, `MONGODB_DB`, `LLM_MODEL`. The temporary provisioner and local vault entry were reported deleted. Reverify authentication and environment scope before relying on them. Initial session and evaluation-list reads need no provider inference.
- Keep M8 in the existing isolated worktree. The eventual destination is this repository’s main branch after M6 verification and separate integration approval. Preserve the worktree until the owner confirms deletion after integration. Publication of handover documentation is a separate decision from merging, changing live settings, or promoting a deployment.

## 6. DONE

| Delivered feature | Exact implementation files and how it works | Evidence |
|---|---|---|
| M1 Atlas foundation, auth, provisioning | `scripts/setup.ts`, `backend/core/db.ts` create/check indexes, generate a random workspace key and store its hash, resolve tenant roles and enforce admin mutations. | [PRD compliance](PRD-COMPLIANCE.md) |
| M2 real ingestion, lifecycle and indexing | `scripts/crawl.ts`, `backend/core/ingest.ts`, `backend/core/chunk.ts`, `backend/core/providers.ts` restrict URLs, parse Markdown/HTML/PDF/TXT, redact, preserve heading/page, checksum, stage replacements, delete and check both indexes. | [Live evidence](TEST-EVIDENCE.md) |
| M3 retrieval | `backend/core/retrieval.ts`, `backend/core/providers.ts` implement ANN/ENN, reciprocal-rank fusion, prefilters, active-version checks, optional Voyage rerankers and source lookup. | [12-way comparison](MILESTONE-6-RETRIEVAL.md) |
| M4 authenticated MCP and shared REST | `mcp/index.ts`, `mcp/server.ts`, `mcp/stdio.ts`, `mcp/config.ts`, `mcp/windows-credential.ts`, `mcp/tools.ts`, `mcp/answer-input.ts` bind HTTP sessions to key hashes, revalidate STDIO credentials and validate tool inputs. `backend/core/http.ts`, `backend/api/dispatch.ts`, `app/api/[...route]/route.ts` expose the same services with structured errors. Tools: search_knowledge, answer_question, get_source, list_collections, ingest_document, delete_document, get_usage. | [MCP/REST evidence](TEST-EVIDENCE.md) |
| M5 cited answers and subsequent remediation | `backend/core/retrieval.ts`, `backend/core/answer-evidence.ts`, `backend/core/answer-language.ts` constrain named sources, validate quotes and scope, check question language, review supported claims and map citations to authorized chunks. | [Source adjudication](MILESTONE-6-SOURCE-REVIEW.md), [v4.1 validation](MILESTONE-6-V4-ANSWER-VALIDATION.md) |
| UI, usage and read views | `app/page.tsx`, `app/evaluation-table.tsx`, `app/layout.tsx`, `app/globals.css`, `next.config.ts` serve Chat, Search, Collections, Evaluation and Usage. `backend/core/providers.ts` records metering; `backend/core/retrieval.ts` aggregates by tenant. Read paths have live evidence. Full browser write coverage is pending. | [Test evidence](TEST-EVIDENCE.md) |
| M6 retrieval benchmark and selected answer evaluation | `eval/milestone-6-questions.json`, `scripts/prepare-evaluation.ts`, `scripts/evaluate.ts`, `scripts/resume-retrieval.ts`, `scripts/count-rerank-tokens.py`, `scripts/verify-retrieval.ts`, `scripts/evaluate-report.ts`, `scripts/evaluate-reviewed-answers.ts`, `scripts/evaluation-evidence.ts`. **Status: complete, results reported, failures under root-cause analysis.** 1,200 retrieval rows + 100/100 selected `reviewed-claims-v4.1` rows (`voyage-4-lite` / `Hybrid + rerank-3-lite`) stored; `KnowledgeEngine-MCP-STDIO-Test-ca5f4ad2677245b6abb2ee8e-a` persisted (`Persist = 2`). | [Retrieval](MILESTONE-6-RETRIEVAL.md), [selected answers](MILESTONE-6-SELECTED-ANSWERS.md) |
| Isolated M8 packaging work | Branch-only changes to `backend/package.json`, `backend/package-lock.json`, `backend/tsconfig.json`, `backend/vercel.json`, `backend/public/.gitkeep`, `backend/core/http.ts`, `next.config.ts`, `vercel.json`, `mcp/server.ts`. `scripts/verify-vercel-backend.mjs` and `tests/deployment.test.ts` check standalone dispatch, routing and private static output. | Read `git show 2dd0eac:docs/TEST-EVIDENCE.md` for the actual build result. |

## 7. IN PROGRESS

**M6 status: complete, results reported, failures under root-cause analysis.** Baseline run `ca5f4ad2677245b6abb2ee8e`: 1,200 retrieval measurements, 12 reports and 94 historical answers. Selected answer run `ca5f4ad2677245b6abb2ee8e-reviewed-claims-v4.1` (`voyage-4-lite` / `Hybrid + rerank-3-lite`): **100/100 distinct cases checkpointed, 76 delivered answers, 24 abstentions, 138/138 returned citations authorized**, `lastStop: "awaiting independent grading"`, and worker lock released (`allLocks: 0`). No mentor-defined numerical targets; Milestone 6 is reported as measured results only.

> **Branch & policy record:** The `reviewed-claims-v4.1` results stay frozen in Atlas and on `handover` as the official M6 record. Minimal root-cause fixes live on the `fix-m6-failures` branch (`CONFIDENCE_THRESHOLD` remains `0.55`, with `cross-tenant-03` recorded as safe conservative gating). Any `v4.2` run on `fix-m6-failures` is tuned against the same 100 questions, so it is a verification rerun rather than an independent held-out test.

### Final measured results (Milestone 6)

| Area | Metric and source | Result (`measured, no target`) |
|---|---|---|
| Retrieval benchmark (`ca5f4ad2677245b6abb2ee8e`) | 12 configurations × 100 questions (1,200 measurements; 80 positive/config; 240 adversarial checks) | Recall@10 `0.8750`–`0.9750`; nDCG@10 `0.7672`–`0.9127`; p50 `452`–`1,038 ms`; p95 `929`–`3,596 ms` (excl. pacing); `$0.00000026`–`$0.00005688`/query; `0` cross-tenant leakage flags (`measured, no target`) |
| Selected retrieval config (`voyage-4-lite` / `Hybrid + rerank-3-lite`) | 100 baseline retrieval checkpoints | Recall@10 `0.9500`; nDCG@10 `0.9127`; p50 `824.8 ms`; p95 `1,203.5 ms`; `$0.00002182`/query (`$0.2182`/10k queries) (`measured, no target`) |
| Selected answer coverage (`1–100`) | Atlas `eval_checkpoints` (`100` selected rows) | `100/100` checkpointed; `76` delivered answers (`75/80` positive, `1/20` foreign label); `24` abstentions (`5/80` positive, `19/20` foreign); `138/138` returned citations authorized (`measured, no target`) |
| Independent grading (`cases 1–44`) | Atlas `selectedRun.interimReview` & [selected answers](MILESTONE-6-SELECTED-ANSWERS.md) | `24/26` (92.3%) corpus-answerable delivered; `21/24` (87.5%) delivered fully grounded (`21/26` = 80.8% corpus-answerable); `44/48` citations supported; `48/48` authorized; `18/18` required refusals passed; `24/24` correct language (English only) (`measured, no target`) |
| Independent grading (`cases 45–100`) | Verbatim-quote review in [selected answers](MILESTONE-6-SELECTED-ANSWERS.md) (4 batches) | `51/55` (92.7%) corpus-answerable delivered (`4` positive abstentions); `44/51` (86.3%) delivered clearly grounded (`4` failed, `3` needs human review); `0/1` required refusals (`cross-tenant-09` answered with `2` caller citations); `80/90` citations clearly supported (`7` unsupported, `3` needs human review); `90/90` authorized; `52/52` delivered answers in question language (`measured, no target`) |
| Independent grading (`cases 1–100` combined) | Frozen `reviewed-claims-v4.1` combined totals | `75/81` (92.6%) corpus-answerable delivered (`6` abstentions); `65/75` (86.7%) delivered / `65/81` (80.2%) corpus-answerable clearly grounded (`7` failed, `3` needs human review); `18/19` (94.7%) required refusals (`cross-tenant-09` missed, `0` foreign chunks leaked); `124/138` (89.9%) citations clearly supported (`11` unsupported, `3` needs human review); `138/138` (100%) authorized; `76/76` (100%) language compliance (`67/67` English, `5/5` Spanish, `4/4` Hindi) (`measured, no target`) |
| Selected answer p95 latency (`answerMs`) | Atlas `eval_checkpoints` (excl. retrieval, pacing & cache wait) | Fresh inference (`n = 75`): p50 `5,442.6 ms`, p95 `13,838.5 ms` linear / `14,466.0 ms` ceil (`n = 24` in 1–44: `3.910 s` / `11.522 s`). All delivered (`n = 76`): p50 `5,246.0 ms`, p95 `14,466.0 ms`. All 100 rows: p50 `4,565.9 ms`, p95 `13,237.1 ms`. End-to-end live combined p95: **not measured** (`measured, no target`) |
| Selected run cost | Atlas `eval_checkpoints` (`155` OpenRouter calls + `100` retrieval rows) | Answer LLM inference: `$0` (`0` null costs, free-tier `:free` model); historical retrieval estimate: `$0.00218202` total (`$0.00002182`/query). Paid LLM cost: **not measured** (`measured, no target`) |
| Failed / abstained / review cases (`measured, no target`) | Combined `1–100` grading (frozen `v4.1` results preserved; historical `94` rows separate) | Required-refusal miss: `cross-tenant-09` (caller citations `[1, 2]`, `0` foreign chunks leaked). Grounding failures (`7`): `exact-02` (`[2, 3]`), `exact-14` (`[1]`), `exact-24` (`[1]`), `semantic-01` (`[1, 7]`), `paraphrase-10` (`[2]`), `paraphrase-15` (`[1]`), `multilingual-08` (`[4]`). Needs human review (`3`): `semantic-13` (`[1]`), `paraphrase-01` (`[6]`), `paraphrase-12` (`[1]`). Corpus-answerable abstentions (`6`): `exact-21`, `cross-tenant-03`, `semantic-16`, `paraphrase-02`, `paraphrase-18`, `multilingual-06` (`measured, no target`). |

**Next exact step:** Complete root-cause analysis for every failed/abstained case (starting with `cross-tenant-09`), get owner approval for minimal fixes and whether to grade cases `45–100`, and keep the frozen `v4.1` results intact as the historical record. No mentor-defined numerical targets; Milestone 6 is reported as measured results only. Keep raw evidence in the authorized evaluation workspace. [Checkpoint timeline and grading rules](MILESTONE-6-SELECTED-ANSWERS.md)

### Known tuned heuristics (`fix-m6-failures`)

| Heuristic (`backend/core`) | Target case | Risk & cleanup note |
|---|---|---|
| `sourceQuote` multiline blank-line tolerance (`answer-evidence.ts:26-33`) | `semantic-16` | Very low risk; matches exact per-line text across `\n` vs `\n\n` while keeping cross-paragraph space replacement rejected. |
| `parseSupportedAnswer` skips individual `...`-ellipsized claims (`answer-evidence.ts:66-79`) | `multilingual-06` | Low risk; fabricated `'unseen'` quotes still fail the draft, and surviving claims still undergo scope, language, and review checks. |
| `isExplicitDefaultRef` delimited table-row check (`answer-evidence.ts:93-111`) | `exact-21` (post-fix `ingest.ts`) | Low risk; requires `Property \| Type \| Default` table header and `\|`-delimited row while rejecting code examples (`port: 3000`). |
| **Corpus workaround:** `isExplicitDefaultRef` fused `PropertyTypeDefaultDescription` check (`answer-evidence.ts:106-109`) | `exact-21` (frozen pre-fix corpus) | **Moderate overfitting risk:** workaround for the frozen pre-fix HTML table-cell fusion defect; remove after a clean re-ingest with fixed `ingest.ts`. |
| `qualifierChecks` table: requires `tokens?` (`API token` queries) and `security` (`security` queries/claims) in `ref.quote` (`answer-evidence.ts:117-120,132-137`) | `cross-tenant-09`, `cross-tenant-03` (`v4.2` `voyage-4/Hybrid` regression) | Added after `v4.2` `--validate` failed `cross-tenant-03` (`voyage-4/Hybrid`: `OrganizationTeams` passed `hasOrgScope` and the model mislabeled general dashboard tabs `"billing, usage, integrations, settings"` as `"Organization-level security settings"` and renamed `"Studio"` to `"Studio management"`). Low-to-moderate risk: rejects answers that omit the explicit qualifier (`security` or `token`) in quotes, so synonymous wording (e.g., `"API keys"` for tokens, or `"hardening"` without `"security"`) abstains. |
| **Corpus workaround:** `hasOrgScope` camel-boundary (`OrganizationTeams`) + non-security `"for enterprise development"` / `"across large teams"` allowance (`answer-evidence.ts:88-91,121,138-149`) | `paraphrase-18`, `paraphrase-02` (frozen pre-fix corpus) | **Moderate overfitting risk:** tied to frozen pre-fix fused HTML (`OrganizationTeams`) and `Why NitroStack?` phrasing; remove after a clean re-ingest with fixed `ingest.ts` and revisit general scope wording. |
| Generator/reviewer prompt rules (`retrieval.ts:158-160,199-200`) | `exact-02/14/24`, `multilingual-06`, `cross-tenant-09`, `cross-tenant-03` | Forbids `...` ellipses, equating Studio `"API keys"` with `"API access tokens"`, adding unquoted qualifiers, or renaming quoted terms (e.g., `"Studio"` → `"Studio management"`). Low-to-moderate risk; stricter quote-only entailment can increase false abstentions on legitimate cross-sentence paraphrases. |

> **`v4.2` validation status:** `ca5f4ad2677245b6abb2ee8e-reviewed-claims-v4.2` passed 11/12 validation cases and failed `cross-tenant-03` (`voyage-4/Hybrid`), so `v4.2` is rejected (`validationStatus` pending Atlas mark as `failed`) and superseded by `reviewed-claims-v4.3` pinned to `ea73e04` (`fix-m6-failures`). Pending OpenRouter daily quota reset (`20/50` remaining < `22` required) before marking `v4.2` failed, seeding `v4.3` manifest, and running `v4.3 --validate`.

## 8. TODO, in priority order

1. **Finish M6 root-cause fixes & optional 45–100 grading:** Milestone 6 is **complete, results reported, failures under root-cause analysis**. No mentor-defined numerical targets; Milestone 6 is reported as measured results only. Keep frozen `v4.1` checkpoints intact; review RCA fixes before modifying code or starting M7.
2. **M7, after approval:** make ingestion and deletion recoverable across interruption/concurrency. Exercise URL and all four upload formats from browser to indexed retrieval with real isolated admin/reader workspaces. Verify idempotency, role changes, cleanup and stale-version removal.
3. **M7 accounting and UI:** reconcile provider responses, REST, MCP and UI per tenant. Preserve unknown costs; separate measured and estimated amounts. Add rate-limit/latency/index-status observability and publish the final answer aggregate to the dashboard. Test delayed responses during workspace switches.
4. **M8 security and integration:** recheck compatible upstream Zod remediation. Integrate verified main and isolated work only with permission; run backend, browser, MCP HTTP/STDIO and NitroStudio regressions against the resulting revision. Preserve benchmark evidence and local branches.
5. **M8 hosted acceptance:** verify isolated Preview identity and standalone artifact; test the five frontend workflows, NitroCloud MCP and dependency health with authorized credentials and provider headroom. Stage, verify, and obtain separate cutover approval. Record the actual deployment URLs/revisions and walkthrough. [Detailed audit plan](PROJECT-AUDIT-2026-12-07.md)

## 9. Known issues and evidence limits

| Severity | Issue and location | Action |
|---|---|---|
| High | Recorded root audit found two high findings from one Zod advisory via NitroStack Core. Standalone backend audit was clean at that time. | Check current upstream compatibility and repeat schema/transport regressions. Avoid a forced major override. |
| High | Production backend last observed serving root Next.js output at `281f264`. Corrected project defaults and locally verified isolated package do not change the old alias. | Inspect the immutable candidate’s function/resources before cutover (§11). |
| High | `backend/core/http.ts` awaits ingestion inside the request; `ingest.ts` removes the document before chunk cleanup. An interruption can leave staged/orphaned chunks. | Durable job state, resumable cleanup and real failure-path tests. |
| High for acceptance | Combined `1–100` frozen `v4.1` grading complete (`65/75` delivered clearly grounded, `7` failed, `3` needs review, `6` positive abstentions, `18/19` required refusals; `cross-tenant-09` missed refusal with `0` foreign leakage). Dashboard reads `eval_runs`; selected runner persists checkpoints. | Keep frozen `v4.1` results as record; fix root causes on `fix-m6-failures` and publish compatible aggregate after review. |
| Medium | `app/page.tsx` collection requests can finish after a session switch and suppress an error as empty. This is a static finding, with no reproduced disclosure. | Cancel obsolete requests and show explicit error states. |
| Medium | Health probes can use Voyage without ordinary usage recording; UI totals can hide partially missing costs. Source reads cap a document at 50 passages while ingestion allows 800. Crawl lacks removed-page reconciliation. | Meter diagnostics, distinguish unknown amounts, paginate sources, reconcile only after complete crawls. |
| Medium | Baseline README/compliance/resume and deployment snapshots lag later evidence; root lint excludes backend, MCP and scripts. | Use this index, widen lint coverage, and refresh acceptance docs after final verification. |

## 10. Testing

Run from the root with Node 24.22.3. The December 7 audit verified all 11 pure tests and TypeScript. Earlier builds/lint and live checks are dated in [test evidence](TEST-EVIDENCE.md). Live suites may create/delete their own test records, write usage and consume quota. Check authorization, credentials, ownership and free allowance before running them; keep the benchmark namespace out of new tests.

| Feature | Command or procedure | Expected evidence |
|---|---|---|
| Chunking, filters, claim envelopes, quotes, language, retry budget | `npm test`; `npm run check`; `npm run lint`; `npm run build` | Unit tests pass, types pass, frontend lint and MCP/Next compilation succeed. |
| Frontend/API read parity | `npm run test:frontend:readonly:live` | Authenticated reads, real evaluation rows and agreement between Next and standalone handlers. |
| HTTP MCP auth/session | Start built MCP on port 3001, then `npm run test:mcp:auth -- 3001` | Valid sessions discover seven tools; malformed, missing and conflicting credentials denied. |
| STDIO/NitroStudio | `npm run build:mcp`, `npm run test:mcp:stdio:live`, then connect the same built launcher in NitroStudio | Initialization, tools/resources, scoped reads and clean shutdown. Historical desktop cited answer worked with blank optional fields. |
| Tenant isolation, lifecycle and retrieval | `npm run test:mcp:live`; `node tests/mcp-retrieval.live.ts` with the built STDIO server and vault | No foreign sources/citations, reader mutations denied, real ANN/ENN/hybrid/rerank results. One prior lifecycle sample measured 7.538 s to index an update, 29 ms stale-version disappearance, 4.120 s post-delete disappearance. |
| Failure, redaction and answers | `npm run test:ingest:failure:live`, `npm run test:redaction:live`, `npm run test:answers:live` | Failed ingest remains retryable, redaction precedes embedding, grounded citations and appropriate abstention. |
| Browser uploads and deployed workflows | With an approved writable test workspace, upload a real PDF, Markdown, HTML and TXT; poll status, search, open citations, replace/re-ingest and delete. Repeat reads as another tenant. | Parser/read evidence exists. Full deployed browser-to-index acceptance and provider 429 recovery remain open. |
| M6 / release artifact | Resume M6 only through §7. In the isolated release tree use its documented local Vercel build and `node scripts/verify-vercel-backend.mjs`. | No duplicate completed IDs; final policy-specific grades. Standalone output has one dispatch function, empty public payload except marker, no private source or Next assets. |

## 11. Deployment

Historical aliases: [frontend](https://nitrostack-knowledge-engine.vercel.app) and [backend](https://nitrostack-knowledge-backend.vercel.app). The frontend used a Next.js deployment; the backend alias last inspected also ran Next.js from the root. Both returned authenticated reads, which do not by themselves prove a standalone backend. NitroCloud MCP deployment and the recorded walkthrough remain unverified.

1. Read the isolated branch runbook with `git show 2dd0eac:docs/RELEASE-READINESS.md`. Verify the existing Vercel project, team, branch and commit. Backend settings last verified: root `backend`, Other preset, Node 24.x, command overrides disabled. The frontend uses a separate root build and HTTPS backend rewrite.
2. For an approved **Preview**, use a source build on Vercel to resolve Linux dependencies. Against the immutable Preview URL check a single Node dispatch function, absence of Next assets and private source/lockfiles, anonymous session 401, authorized Preview tenant/session and evaluation list 200, and invalid usage period 400. Do not use provider health as a read-only availability probe.
3. After separate staging approval, build the same SHA without assigning the production domain. Record the existing deployment for rollback. Verify staged resources and authorized reads; promote only on cutover approval. The isolated branch includes main-push suppression in both Vercel manifests. Main and Preview branches can have different deployment triggers.
4. Verify the hosted MCP revision over HTTPS, authenticated initialize, tool discovery and scoped reads. Capture the real walkthrough only after hosted tests pass. Keep keys and browser developer tools off camera.

## 12. Git and repository continuity

**The next agent should work from the GitHub branch `handover`.** From a fresh clone, run `git switch handover` and confirm `git status -sb` shows `handover...origin/handover`. The original Windows checkout now uses this branch. The separate Milestone 8 worktree is preserved.

| GitHub ref | Contents at transfer |
|---|---|
| [handover](https://github.com/Kadamomkar2409/NitroStack-Knowledge-Engine/tree/handover) | Continuation branch with the M6 history, master handover at `cbaf369` and December 7 audit at `9b22056`. |
| [main](https://github.com/Kadamomkar2409/NitroStack-Knowledge-Engine/tree/main) | Eventual integration destination at `281f264`. Integration requires separate approval. |
| [milestone-8-isolated](https://github.com/Kadamomkar2409/NitroStack-Knowledge-Engine/tree/milestone-8-isolated) | Release candidate at `2dd0eac`, including `761b25e`, `8701f1f`, `e9b1717` and `f0210f4`. |
| [handover-2026-12-08](https://github.com/Kadamomkar2409/NitroStack-Knowledge-Engine/tree/handover-2026-12-08) (tag) | Original handover snapshot at `cbaf369`. The subsequent audit and transfer update are on the handover branch. |

No local-only project source, documentation or branch commits remain. Credentials must be provisioned separately. Local environment files, logs, dependencies and generated build output are intentionally ignored. Benchmark records remain in the authorized Atlas workspace.

Use `git log --all --graph --decorate --oneline` and `git worktree list` to inspect history. Relevant M6 milestones are `41d703e` (retrieval verification), `2694ee9` (v4.1), `b5d3da5` (selector), `97abba6` (44-case grading), `e68a3da` (69) and `f8de27f` (94).

## 13. Rules for the next agent

Read [AGENTS.md](../AGENTS.md) before touching code. Work one milestone at a time. Use real services and real documents for integration; pure logic tests may use small fixtures. Read current official provider documentation before using provider APIs. Space Voyage requests at least 22 seconds apart and respect token limits and backoff. Verify metadata before free OpenRouter inference; obtain approval for paid usage. Preserve tenant isolation, historical checkpoints and frozen benchmark inputs. Review any schema, production, deployment, integration or push action with the owner. Update DONE, IN PROGRESS and TODO after each work session.

## 14. Resume prompt

> Read docs/HANDOVER.md, AGENTS.md and docs/MILESTONE-6-SELECTED-ANSWERS.md. Milestone 6 is complete, results reported, failures under root-cause analysis (100/100 selected cases checkpointed, lock released; no mentor-defined numerical targets). Preserve the frozen retrieval, historical, and v4.1 answer rows. Review the root-cause analysis for failed cases before any code fixes or Milestones 7/8.

## Documentation Index

Every first-party Markdown file in the audited worktree is listed below. Status describes fitness for its stated purpose as of December 8. Dated evidence can remain valid when its resume guidance has been superseded. No whole file was identified as a duplicate. Generated outputs and installed third-party package documentation are outside the project index.

| Path | Purpose | Status |
|---|---|---|
| [AGENTS.md](../AGENTS.md) | Project execution, secret handling, quota and milestone rules. | Up to date |
| [PRD NitroStack Knowledge Engine.md](../PRD%20NitroStack%20Knowledge%20Engine.md) | Original v1.1 requirements and acceptance criteria; implementation differences are listed in §5. | Up to date |
| [README.md](../README.md) | Setup, API, MCP and usage overview; its benchmark command and deployment conclusions predate later verification. | Outdated |
| [docs/HANDOVER.md](HANDOVER.md) | Master continuity document and current resume procedure. | Up to date |
| [docs/ARCHITECTURE-AND-ADOPTION.md](ARCHITECTURE-AND-ADOPTION.md) | Shared-core architecture and company adoption guide; closing benchmark/release status is stale. | Outdated |
| [docs/MILESTONE-6-EVALUATION.md](MILESTONE-6-EVALUATION.md) | Historical retrieval completion and legacy answer-failure analysis; valid for that cohort. | Up to date |
| [docs/MILESTONE-6-RESUME.md](MILESTONE-6-RESUME.md) | Historical retrieval recovery and full-evaluator procedure; superseded for selected answers. | Outdated |
| [docs/MILESTONE-6-RETRIEVAL.md](MILESTONE-6-RETRIEVAL.md) | Verified 12-configuration retrieval results and cost/latency comparison. | Up to date |
| [docs/MILESTONE-6-SELECTED-ANSWERS.md](MILESTONE-6-SELECTED-ANSWERS.md) | Selected-run timeline and resume command; read through the December 8 entry. | Up to date |
| [docs/MILESTONE-6-SOURCE-REVIEW.md](MILESTONE-6-SOURCE-REVIEW.md) | Evidence and refusal adjudications used to correct legacy scoring and source handling. | Up to date |
| [docs/MILESTONE-6-V3-ANSWER-RUN.md](MILESTONE-6-V3-ANSWER-RUN.md) | Frozen v3 validation results; its executable instructions now target different code. | Outdated |
| [docs/MILESTONE-6-V4-ANSWER-VALIDATION.md](MILESTONE-6-V4-ANSWER-VALIDATION.md) | v4.1 validation, real replay and request estimates; its proposed run was subsequently approved. | Outdated |
| [docs/PRD-COMPLIANCE.md](PRD-COMPLIANCE.md) | Requirement traceability; several M6 milestone and completion entries predate the stored comparison. | Outdated |
| [docs/PROJECT-AUDIT-2026-12-07.md](PROJECT-AUDIT-2026-12-07.md) | December 7 audit and detailed M7/M8 plan, committed on handover; its dated 69/100 snapshot is historical. | Up to date |
| [docs/RELEASE-READINESS.md](RELEASE-READINESS.md) | Deployment gates and walkthrough; main predates the separate M8 standalone candidate evidence. | Outdated |
| [docs/TEST-EVIDENCE.md](TEST-EVIDENCE.md) | Historical test and integration records; use the selected-run report and isolated branch for later checks. | Outdated |
