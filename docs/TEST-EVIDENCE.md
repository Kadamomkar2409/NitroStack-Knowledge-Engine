# Verification and evidence

Audit date: 2026-12-02. No production deployment settings or Atlas production records were changed. Live integration fixtures were run under unique test tenant IDs and deleted only after successful verification.

## Standalone Vercel backend verification, December 4, 2026

Verified commit `f0210f4` in the isolated Milestone 8 worktree. The local build used Node 24.22.3 and Vercel CLI 50.44.0. The native 68.2.0 builder had previously stopped while creating a Windows cache symlink (EPERM). No locally built Windows output was uploaded.

| Check | Measured result |
| --- | --- |
| Root and backend TypeScript, configured frontend lint, unit tests | Both type checks and lint passed. All 11 tests passed. |
| `vercel build --standalone` and `node scripts/verify-vercel-backend.mjs` | Preview-target Build Output API v3, exactly one function at `api/dispatch.func`, `nodejs24.x`, 120-second maximum. The emitted JavaScript handler loaded successfully. |
| Static output | The only entry was `.gitkeep`. The earlier local build had included backend TypeScript and the lockfile. The corrected build contains neither and has no Next.js assets. |
| Routing and authentication | The generated rewrites resolved session, nested evaluation and usage paths. Against the local packaged handler, anonymous session returned structured 401. With existing approved Atlas read access, session returned 200 for the expected tenant, evaluation returned 200 with an array, and an invalid usage period returned structured 400. Authenticated responses carried `Cache-Control: no-store`. |
| Hosted status | Read-only Vercel metadata confirmed the corrected project defaults. The production alias still serves `281f264`. All five required names are set in Production and missing from general Preview. Hosted verification of the candidate remains pending. |

## Local code checks

### Isolated Milestone 8 release review

The release branch began at `281f264`. Node 24.22.3 installed both lockfiles in the separate worktree. Both the bundled and split-site Next.js production builds passed, along with MCP compilation, TypeScript, configured lint and ten tests. The new regressions cover remote HTTPS and local loopback rewrites, both REST entry points' Bearer challenges, no-store responses and denied cross-origin preflight. The UI uses a same-origin proxy. Neither REST entry point grants a foreign browser origin access.

A production Next.js process forwarded four real requests to the separate local backend handler. Anonymous session returned 401, authorized session and evaluation returned 200, and invalid usage period returned a structured 400. The authenticated Atlas route suite checked eight documents, one collection, four usage groups and two saved evaluations. MCP HTTP passed its credential and session checks on an explicitly selected second loopback address. The default loopback address did not accept that listener. Compiled STDIO passed resource reads, seven-tool discovery, Atlas usage and collections, and clean shutdown. Prior live cross-tenant tests are recorded below. The isolated review used no new cross-tenant fixtures, provider inference or benchmark records.

The root npm audit still reported two high package entries for GHSA-mrhx-c7xc-m3w5. The backend audit was clean. Neither Core 1.1.3 nor the 1.1.4 beta accepts the patched Zod major, and 3.25.76 was still the latest published 3.x.

Before the production reads, Vercel reported Hobby usage of 31 out of 1,000,000 included function invocations, under 0.01 active CPU hours out of four and 0.02 GB-hours of memory out of 360. On both documented HTTPS aliases, anonymous session returned 401, authenticated session matched the expected tenant, and collections, documents, evaluation and usage returned 200 with the expected response shapes. In Chrome, the deployed frontend rendered eight document rows, two evaluation rows and four usage rows. These checks used GET requests only. The health endpoint invokes an embedding model and was excluded. Project settings, snapshot IDs and the backend root discrepancy are recorded in [release readiness](RELEASE-READINESS.md).

### Production-readiness recheck during the retrieval benchmark

- On Node 24.22.3, all eight unit tests, the TypeScript check, configured frontend lint, and the MCP and Next.js production builds passed.
- Local MCP HTTP passed all eight initial credential rejection cases, session continuation checks, tool discovery and Atlas collection reads with both supported credential headers. The compiled STDIO launcher passed initialization, seven-tool discovery, resource discovery and reads, usage, collections and clean EOF. The NitroStudio desktop UI was last checked separately as recorded below.
- Authenticated frontend routes returned one collection, eight documents, four usage groups and two saved evaluation runs in the normal workspace. Standalone backend dispatch denied unauthenticated evaluation access and returned the same rows as the frontend for the authenticated workspace. The read-only check now selects an indexed document for the status request because refreshing a pending document can persist a state transition.
- Chrome rendered the two real evaluation rows in a local production build configured to use its bundled backend. In Collections, the file picker submitted the project PRD PDF, repository README Markdown, official NitroStack overview HTML, and plain text extracted from that overview. Each parser produced readable text. All four multipart submissions used a unique collection name and deliberately invalid visibility. Each reached backend visibility validation after parsing and displayed the server error in the browser. A malformed multipart request returned HTTP 400 with code `invalid_multipart`. Fresh persistence, indexing and retrieval for these files remain unverified. These checks sent zero embedding or answer requests.
- The root npm audit reported two high package entries for one advisory. The standalone backend audit reported zero findings. Published Core 1.1.3 and 1.1.4-beta.1 both declare Zod `^3.25.28`. The newest published 3.x is 3.25.76 and the first patched release is 4.6.6. The transitive 4.6.7 installation under MCP Server v2 does not replace Core's 3.x resolution. [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)

| Check | Result |
|---|---|
| `npm test` | PASS, 8 tests, 0 failed. Includes chunk bounds/metadata, server-derived filters, fail-closed auth/RBAC, retry eligibility, empty optional answer-model handling, and daily free-call retry caps. |
| `npm run check` | PASS, TypeScript no-emit. |
| `npm run build` | PASS, MCP TypeScript output and Next.js production build. |
| `git diff --check` | PASS after final edits. |
| `npm run lint` | PASS, ESLint 10.16.0 with Next core web vitals plugin, TypeScript ESLint and React Hooks rules over `app` and `next.config.ts`; two effect timing findings were fixed. |

The shell's default Node was 24.17.0 and its Atlas SRV lookup failed with `ECONNREFUSED`. Repeating Atlas operations with Node 24.22.3 succeeded. No process-local DNS override was used. The supported Windows runtime is pinned in `.node-version`.

## Real Atlas and MCP checks

- Atlas ping succeeded with the normal Node 24.22.3 system resolver.
- Read-only inventory returned six collections in the configured application database. The `chunks` collection has `knowledge_text` and `knowledge_vector`, both `READY` and `queryable`. This does not inspect other databases or the Atlas control plane.
- `tests/mcp-stdio.live.ts` passed against the production build: initialize, all seven tools, all three listed resources, one URI template, both static resource reads, real `get_usage`, real `list_collections`, and clean STDIO EOF shutdown.
- Repeated after this turn's production MCP build with Node 24.22.3: `npm run test:mcp:stdio:live` passed initialization, seven tools, three resources, resource reads, Atlas-backed `get_usage` and `list_collections`, and clean shutdown.
- The actual production MCP command `npm start` listened on `127.0.0.1:3000/mcp`. `tests/mcp-auth.live.ts 3000` passed missing/invalid/malformed/duplicate/conflicting credential rejection, valid Bearer and `X-API-Key` sessions, seven-tool discovery, `list_collections`, and credential-required session continuation. The server was stopped gracefully and port 3000 was free afterward.
- Repeated this turn against a locally launched production `npm start`: all eight invalid/missing/conflicting/duplicate credential cases were denied with 401; Bearer and static-key sessions both initialized, listed all seven tools, called real Atlas `list_collections`, and rejected unauthenticated follow-up requests. Only the test-launched server was stopped.
- The current expanded `tests/mcp.live.ts` passed with real Atlas, Voyage and OpenRouter. It provisioned isolated Workspace A admin, Workspace B admin and Workspace A reader principals; exercised HTTP MCP, STDIO MCP and REST; verified both Atlas query filters, zero cross-tenant sources/results/citations/counts, reader mutation denial, usage isolation and authorized deletion; and removed only its run-owned Atlas and vault records.
- The live update/delete sample measured 7,538 ms from update commit to both indexes queryable, 29 ms for old-version removal from both indexes, and 4,120 ms for deletion disappearance from both indexes. These are one isolated test run, not service-level objectives.
- That test run recorded 15 Voyage `voyage-4` calls / 2,617 tokens at a list-price estimate of $0.00015702, and one OpenRouter free-model call / 2,032 tokens / reported cost $0. The Atlas usage rows were cleaned with the test tenant after verification.
- NitroStudio Desktop v1.4.22 was reconnected to the current `dist/mcp/stdio.js` using Node 24.22.3. Initialization and seven-tool discovery were present; the real `answer_question` call with blank optional fields succeeded against `nitrostack-docs`, returned cited sources in 5,149 ms, and reported 10 Voyage tokens plus 1,039 tokens from a `:free` OpenRouter model. No project credentials or configuration were changed.
- After the dependency update, STDIO initialize, tools/list, three resources, reads, `get_usage`, `list_collections`, and clean EOF passed again. Production HTTP auth tests again rejected missing, invalid, malformed, duplicate and conflicting credentials and accepted Bearer/X-API-Key for all seven tools plus real Atlas `list_collections`.

- `tests/failed-ingestion.live.ts` passed against real Atlas and docs.nitrostack.ai: two missing-provider-key attempts preserved `failed` status with no staged chunks; restoring the real Voyage key then indexed 19 chunks, recorded 457 tokens, and an identical re-ingest remained idempotent. The isolated tenant, document, chunks and usage were removed by the test.
- `tests/redaction.live.ts` passed with a real documentation page and a run-owned tenant: the process-local pattern was applied to title and all 11 chunks before Atlas storage/embedding; both indexes reached `indexed`; Voyage reported 785 tokens. Cleanup assertions passed and only the test-owned records were removed.
- `tests/frontend-readonly.live.ts` passed against the actual Next route handlers and real Atlas using the existing workspace credential: session identity, collections, documents, one document status, usage and saved evaluation runs returned HTTP 200. It deliberately skipped `/api/health`, which calls Voyage and OpenRouter. Local handler latency measured 17-47 ms.
- Repeated this turn: authenticated local Next route checks returned HTTP 200 for session, collections, documents, document status, usage and evaluation runs; 1 collection, 8 documents, and 4 usage groups were returned. Provider health was deliberately skipped to avoid unneeded paid/quota-sensitive calls.
- Current local quality checks passed: `npm test` (8/8), `npm run check`, `npm run lint`, and `npm run build`. `npm run build:mcp` and the real STDIO test also passed. `git diff --check` passed after the evidence updates.

## Evaluation

- `eval/milestone-6-questions.json` contains 100 labeled questions over eight real NitroStack documentation pages: exact, semantic, paraphrase, Spanish/Hindi multilingual, and cross-tenant adversarial.
- The prior real smoke run on 2026-11-28 resolved all labels to Atlas chunks and measured Recall@10 1.0, nDCG@10 1.0, grounded answer 1.0, eight citations, and cross-tenant denial. One query took 26.356 seconds including provider pacing; the stored Voyage list-price estimate was 0.00002112 USD per query.
- Atlas Free Usage balances for voyage-4, rerank-3-lite, rerank-3, voyage-4-lite, and voyage-4-large were confirmed by the user on 2026-12-02. Before this resumed run, a read-only OpenRouter `GET /api/v1/key` metadata request verified free tier and 50 of 50 free-model requests remaining; no inference was used to check the balance.
- The current isolated run uses 8 real documents and 141 chunks and reuses voyage-4 vectors. Preparation issued 10 alternate-model embedding requests. All three model copies are filtered by the run-owned tenant, collection, and model in existing Atlas indexes.
- Run `ca5f4ad2677245b6abb2ee8e` advanced to 94 of 100 complete question checkpoints for `voyage-4-lite` / Vector; six answer rows remain, including one with its retrieval cached. The harness counted exactly 50 free-model request attempts and stopped at the verified daily cap. The isolated tenant usage aggregate now records 94 successful OpenRouter free-model answers / 92,664 tokens / $0 reported cost, plus 95 Voyage search calls / 1,232 tokens and the previously prepared embeddings. Total Voyage published-price estimate for this evaluation tenant is $0.00129346. This configuration did not complete, so no new Recall@10, nDCG@10, grounded-answer, latency, or per-query cost aggregate is claimed. No request was sent after the quota pause.
- The initial 18-second answer timeout was raised to 60 seconds, with bounded retry spacing. Every free-model attempt, including retries, consumes the current run's metadata-derived quota budget. Local unit tests cover the attempt cap.
- The 12-configuration benchmark is incomplete: only one of twelve configurations has started, and it has not reached 100 questions (94/100 checkpoints now complete). No full-run metrics or comparison row are claimed. Resume the exact workspace and checkpoints using [Milestone 6 resume instructions](MILESTONE-6-RESUME.md); rerun only after the next daily free quota is confirmed.
- Voyage calls used the user-confirmed free-token allocations. Atlas usage costs are published-price estimates, not invoices; these requests stayed within the free allowances. OpenRouter completions used its `:free` model and reported 0 cost. The benchmark is paused until its next daily allowance can be confirmed.
## Existing Vercel deployments

Read-only public probes on 2026-12-01 returned:

| URL | Result | Meaning |
|---|---:|---|
| `https://nitrostack-knowledge-engine.vercel.app/` | 200 | Public frontend responds. |
| Frontend `/api/session` without auth | 401 | Authentication is enforced. |
| `https://nitrostack-knowledge-backend.vercel.app/api/session` without auth | 401 | Backend route responds and authentication is enforced. |

Repository configuration is visible in root `vercel.json` (Next.js) and `backend/vercel.json` (Node API rewrite; 120-second function duration). The Vercel CLI is not installed, there are no local `.vercel/project.json` links, and the browser session is not authenticated to Vercel. Read-only browser inspection reached Vercel's login flow and then a GitHub sign-in page; no credentials were entered. Therefore the actual project status, GitHub connection, dashboard root directories, runtime environment names and authenticated workflows have not been verified. No deployment or environment configuration was changed.

The Vercel health route performs live Atlas, index, Voyage and OpenRouter checks. It requires workspace authentication; it was not called anonymously because that would be a valid 401, not a health result, and no credential was placed into a command, URL, browser store or report.

## Dependency audit

The root project now overrides `cross-spawn` to patched `7.1.0`, within the MCP SDK's declared `^7.0.5` range. The latest advisory identifies 7.1.0 as patched. Regression checks for build, STDIO, HTTP auth and Atlas tool calls passed after the change. The lockfile adds only lint-tooling packages and changes the single runtime package version `cross-spawn`; other locked package versions did not move.

`npm audit` and `npm audit --omit=dev` report zero critical and two high package findings for the same Zod advisory, GHSA-mrhx-c7xc-m3w5: `@nitrostack/core` and transitive Zod 3.25.76. The advisory lists Zod 4.6.6 as patched; npm currently has no Zod 3 patch above 3.25.76. `@nitrostack/core@1.1.3` (latest stable) declares `zod: ^3.25.28`; available `1.1.4-beta.1` also declares Zod 3. The official MCP SDK accepts both Zod 3 and 4, but that does not relax the direct NitroStack Core contract. `zod-to-json-schema@3.25.2` accepts either version, but Core's exported `z` types and dependency remain Zod 3. Therefore there is no compatible, nonbreaking resolution published in the current package metadata. The explicit application `visibility` array is capped at 20 items. HTTP JSON parsing uses Express's 100 KiB default body limit; the installed MCP STDIO SDK caps its read buffer at 10 MiB. These bounds are defense in depth, not a dependency fix or proof that all SDK schema paths are immune. Keep the issue as a release blocker; do not force Zod 4. The separate backend lockfile audit remains zero vulnerabilities.

`npm audit --prefix backend --omit=dev` reports zero vulnerabilities. The frontend lint uses ESLint 10.16.0 with Next.js's direct core-web-vitals plugin, TypeScript ESLint and React Hooks rules. Runtime/framework dependencies were not upgraded.

## Commands for a repeat run

```powershell
npm test
npm run check
npm run build
# Use Node.js 24.22.3 or newer within Node 24 for Atlas live checks.
node tests/mcp-stdio.live.ts
# With the production MCP server running on port 3000:
npm run test:mcp:auth -- 3000
# Creates isolated real-service tenants and makes rate-limited Voyage/OpenRouter calls.
npm run test:mcp:live
```

The live security suite creates real temporary Atlas workspaces/documents and touches external providers. Run it only after checking free quotas. It performs its cleanup after successful verification; a failed run prints a run namespace for safe inspection.

## Verification during the retrieval run

The original evaluator remained active. A tenant-scoped read found 23 retrieval scores, 94 completed answer checkpoints, and zero completed retrieval configurations at the time of inspection. OpenRouter key metadata returned zero available daily free requests.

- The existing build passed `npm run test:mcp:stdio:live` on Node 24.22.3, including Atlas reads, seven tools, three resources and EOF shutdown. NitroStudio Desktop showed the existing STDIO project and the seven tool names. This inspection did not execute a desktop tool.
- The shared upload parser extracted 14 numbered pages from the tracked PRD PDF and read the real PRD Markdown, built frontend HTML, and installed TypeScript license text. This covers parsing only. The upload-to-index workflow remains pending.
- Production dependency audits returned two high findings at the root and zero in the standalone backend. Both package manifests matched their lockfile dependency declarations.
- The retrieval verifier refused to print a comparison with zero of twelve stored configurations. After completion it checks the question IDs, workspace labels, leakage flags, ranking scores, costs and timing aggregates before printing the comparison.

### Local evaluation-view verification after 2e30d64

The evaluator and monitor execution sessions were unavailable. Windows showed no matching processes. The run-owned vault identity verified 51 retrieval scores, 94 completed answer checkpoints and zero complete retrieval configurations. No evaluation writes or provider requests were made.

Production build, lint, type check and the authorized frontend read-only suite passed. The evaluation view now shows the embedding model, retrieval configuration, available grounded accuracy, phase and measured question count, including older smoke records. The integration test rendered both real stored reports, checked their model, count and cost, and compared the Next and standalone backend responses. The standalone handler returned 401 without credentials and 200 with no-store for the authorized read. Deployed workflows still require separate verification.

On the supervised retrieval resume, Atlas initially returned 51 retrieval scores, 94 completed answer rows and zero retrieval configurations. After startup Atlas returned 53 retrieval scores, 94 completed answers and one run lock. The prior terminal sessions had no retained exit result. The OS boot predates those sessions and the Application log search returned no matching Node or PowerShell crash event. The cause of the prior stop remains unknown. Type checking and all eight existing unit tests passed. The full retrieval comparison awaits the automatic verifier.
