# Verification and evidence

Audit date: 2026-12-01. No production deployment settings or Atlas production records were changed. Live integration fixtures were run under unique test tenant IDs and deleted only after successful verification.

## Local code checks

| Check | Result |
|---|---|
| `npm test` | PASS, 5 tests, 0 failed. Includes chunk bounds/metadata, server-derived filters, fail-closed auth/RBAC, and retry eligibility for failed ingestion versions. |
| `npm run check` | PASS, TypeScript no-emit. |
| `npm run build` | PASS, MCP TypeScript output and Next.js production build. |
| `git diff --check` | PASS after final edits. |
| Lint | NOT CONFIGURED. Next.js 16 no longer runs ESLint during `next build`; no lint command/config is present. |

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

Repository configuration is visible in root `vercel.json` (Next.js) and `backend/vercel.json` (Node API rewrite; 120-second function duration). There are no local `.vercel/project.json` links and no authenticated Vercel CLI session. Therefore the actual project status, GitHub connection, dashboard root directories, runtime environment names and authenticated `/api/health` have not been verified. No deployment or environment configuration was changed.

The Vercel health route performs live Atlas, index, Voyage and OpenRouter checks. It requires workspace authentication; it was not called anonymously because that would be a valid 401, not a health result, and no credential was placed into a command, URL, browser store or report.

## Dependency audit

`npm audit --omit=dev` reported:

- `cross-spawn@7.0.6`, critical, GHSA-ghv9-86vm-4v8m (Windows batch-file command injection).
- Zod 3.25.76, high, GHSA-mrhx-c7xc-m3w5 (oversized constrained-collection memory exhaustion); the audit reported no available fix through the current dependency graph.

No package was upgraded because `AGENTS.md` requires asking before upgrades. This is an unresolved production-readiness issue. The installed MCP SDK pulls `cross-spawn`; NitroStack core and MCP SDK consume the Zod dependency graph. Review an SDK-compatible fix and regression-test it before company adoption.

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
