# Verification and evidence

Audit date: 2026-12-01. No production deployment settings or Atlas production records were changed. Live integration fixtures were run under unique test tenant IDs and deleted only after successful verification.

## Local code checks

| Check | Result |
|---|---|
| `npm test` | PASS, 6 tests, 0 failed. Includes chunk bounds/metadata, server-derived filters, fail-closed auth/RBAC, retry eligibility for failed ingestion versions, and empty optional answer-model handling. |
| `npm run check` | PASS, TypeScript no-emit. |
| `npm run build` | PASS, MCP TypeScript output and Next.js production build. |
| `git diff --check` | PASS after final edits. |
| `npm run lint` | PASS, ESLint 10.16.0 with Next core web vitals plugin, TypeScript ESLint and React Hooks rules over `app` and `next.config.ts`; two effect timing findings were fixed. |

The shell's default Node was 24.17.0 and its Atlas SRV lookup failed with `ECONNREFUSED`. Repeating Atlas operations with Node 24.22.3 succeeded. No process-local DNS override was used. The supported Windows runtime is pinned in `.node-version`.

## Real Atlas and MCP checks

- Atlas ping succeeded with the normal Node 24.22.3 system resolver.
- Read-only inventory returned six collections in the configured application database. The `chunks` collection has `knowledge_text` and `knowledge_vector`, both `READY` and `queryable`. This does not inspect other databases or the Atlas control plane.
- `tests/mcp-stdio.live.ts` passed against the production build: initialize, all seven tools, all three listed resources, one URI template, both static resource reads, real `get_usage`, real `list_collections`, and clean STDIO EOF shutdown.
- The actual production MCP command `npm start` listened on `127.0.0.1:3000/mcp`. `tests/mcp-auth.live.ts 3000` passed missing/invalid/malformed/duplicate/conflicting credential rejection, valid Bearer and `X-API-Key` sessions, seven-tool discovery, `list_collections`, and credential-required session continuation. The server was stopped gracefully and port 3000 was free afterward.
- The current expanded `tests/mcp.live.ts` passed with real Atlas, Voyage and OpenRouter. It provisioned isolated Workspace A admin, Workspace B admin and Workspace A reader principals; exercised HTTP MCP, STDIO MCP and REST; verified both Atlas query filters, zero cross-tenant sources/results/citations/counts, reader mutation denial, usage isolation and authorized deletion; and removed only its run-owned Atlas and vault records.
- The live update/delete sample measured 7,538 ms from update commit to both indexes queryable, 29 ms for old-version removal from both indexes, and 4,120 ms for deletion disappearance from both indexes. These are one isolated test run, not service-level objectives.
- That test run recorded 15 Voyage `voyage-4` calls / 2,617 tokens at a list-price estimate of $0.00015702, and one OpenRouter free-model call / 2,032 tokens / reported cost $0. The Atlas usage rows were cleaned with the test tenant after verification.
- The public MCP connection was not opened in NitroStudio Desktop during this audit. Earlier successful desktop use is historical user verification, not a new desktop GUI test.
- After the dependency update, STDIO initialize, tools/list, three resources, reads, `get_usage`, `list_collections`, and clean EOF passed again. Production HTTP auth tests again rejected missing, invalid, malformed, duplicate and conflicting credentials and accepted Bearer/X-API-Key for all seven tools plus real Atlas `list_collections`.
- NitroStudio `answer_question` failure reproduced through the real STDIO server using a real-corpus query, `collection: "nitrostack-docs"`, and an empty optional `model`. The server returned `invalid_input` at `model` (`too_small`) before retrieval or provider requests. The answer schema now accepts empty/whitespace model values and normalizes them to the configured default; generated MCP schema confirms `model` is optional and has no minimum length. Named models retain the existing pipeline allowlist. Unit test, production build, and STDIO initialize/tools/resources/Atlas read-only regressions passed after the fix. No Voyage or OpenRouter inference call was made because account-wide Voyage free balance remains unverified; NitroStudio GUI answer verification is pending.
- `tests/failed-ingestion.live.ts` passed against real Atlas using a unique test tenant and a real docs.nitrostack.ai page. Removing Voyage configuration from only the test process caused the normal ingestion/provider path to fail before any network request. On two attempts, Atlas retained status `failed`, same-content retry was allowed, no chunks remained, and the script removed only its own tenant and document. No Voyage or OpenRouter call was made.
- `tests/frontend-readonly.live.ts` passed against the actual Next route handlers and real Atlas using the existing workspace credential: session identity, collections, documents, one document status, usage and saved evaluation runs returned HTTP 200. Its final summary contains counts and statuses; the existing request logger also emits route and tenant fields, but no credentials. It deliberately skipped `/api/health`, which calls Voyage and OpenRouter. Local handler latency measured 17–47 ms in this run.

## Evaluation

- `eval/milestone-6-questions.json` contains 100 questions over eight real documentation pages and five query categories.
- `scripts/evaluate-smoke.ts` had a successful real smoke run on 2026-11-28: all labels resolved to real Atlas chunks; Recall@10 1.0, nDCG@10 1.0, grounded answer 1.0, eight citations, cross-tenant denial passed; one answer query's end-to-end latency was 26.356 seconds including provider pacing. Stored cost estimate was $0.00002112/query.
- `evaluate:report` successfully read the two stored historical/smoke rows from Atlas and rendered a Markdown comparison table.
- The full evaluation matrix is **not run**. A fresh OpenRouter metadata check reported free-tier account `true`, `48` free-model calls remaining out of `50`. A maximum of 960 answer calls would take at least 20 daily quota windows at that remaining quota. Voyage requires 10 alternate-model embedding batches plus up to 1,200 query-embedding and 600 rerank requests; project policy spaces calls at least 22 seconds apart, giving about 11 hours of Voyage request pacing before indexing/retries. Do not start this run until the Voyage dashboard confirms remaining free-token allocation and billing status.

Voyage pricing documentation lists a one-time 200-million-token free allocation for current embedding and rerank models. The local API does not expose account-wide remaining free tokens or billing status, so Atlas application usage telemetry cannot prove the account has unused allowance. No claim of account-wide Voyage quota or final invoice is made.

## Existing Vercel deployments

Read-only public probes on 2026-12-01 returned:

| URL | Result | Meaning |
|---|---:|---|
| `https://nitrostack-knowledge-engine.vercel.app/` | 200 | Public frontend responds. |
| Frontend `/api/session` without auth | 401 | Authentication is enforced. |
| `https://nitrostack-knowledge-backend.vercel.app/api/session` without auth | 401 | Backend route responds and authentication is enforced. |

Repository configuration is visible in root `vercel.json` (Next.js) and `backend/vercel.json` (Node API rewrite; 120-second function duration). There are no local `.vercel/project.json` links and no authenticated Vercel CLI session. Read-only browser inspection reached Vercel's login flow and then a GitHub sign-in page; no credentials were entered. Therefore the actual project status, GitHub connection, dashboard root directories, runtime environment names and authenticated workflows have not been verified. No deployment or environment configuration was changed.

The Vercel health route performs live Atlas, index, Voyage and OpenRouter checks. It requires workspace authentication; it was not called anonymously because that would be a valid 401, not a health result, and no credential was placed into a command, URL, browser store or report.

## Dependency audit

The root project now overrides `cross-spawn` to patched `7.1.0`, within the MCP SDK's declared `^7.0.5` range. The latest advisory identifies 7.1.0 as patched. Regression checks for build, STDIO, HTTP auth and Atlas tool calls passed after the change. The lockfile adds only lint-tooling packages and changes the single runtime package version `cross-spawn`; other locked package versions did not move.

`npm audit` and `npm audit --omit=dev` report zero critical and two high package findings for the same Zod advisory, GHSA-mrhx-c7xc-m3w5: `@nitrostack/core` and transitive Zod 3.25.76. The advisory lists Zod 4.6.6 as patched; npm currently has no Zod 3 patch above 3.25.76. `@nitrostack/core@1.1.3` (latest stable) declares `zod: ^3.25.28`; available `1.1.4-beta.1` also declares Zod 3. The official MCP SDK accepts both Zod 3 and 4, but that does not relax the direct NitroStack Core contract. `zod-to-json-schema@3.25.2` accepts either version, but Core's exported `z` types and dependency remain Zod 3. Therefore there is no compatible, nonbreaking resolution published in the current package metadata. The project has one explicit Zod array schema (`visibility`) capped at 20 items; HTTP input also goes through Express's default JSON parser limit. These bound the obvious HTTP inputs but do not remove the dependency finding; STDIO input does not pass through that HTTP parser limit, so this is not a complete mitigation. Keep the issue as a release blocker; do not force Zod 4. The separate backend lockfile audit remains zero vulnerabilities.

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
