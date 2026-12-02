# Release readiness, troubleshooting and walkthrough

## Readiness checklist

| Area | Status | Evidence / next action |
|---|---|---|
| Unit/type/build/lint | PASS | Eight unit tests, TypeScript, configured ESLint, MCP compilation and the Next.js production build passed. |
| Dependency security | PARTIAL / BLOCKER | Critical `cross-spawn` fixed with compatible 7.1.0 override. Two high findings remain for Zod 3 through NitroStack Core; the patched Zod version is a major upgrade outside the SDK's declared range. |
| Atlas | PASS, scoped | Existing application DB responds; two app indexes on `chunks` are READY/queryable. Other databases and cluster-wide index inventory were not inspected. |
| Workspace security | PASS | Real auth, RBAC, tenant/visibility predicates and foreign-session checks passed over HTTP MCP, STDIO and REST. |
| Provider usage | PARTIAL | Read-only OpenRouter metadata confirmed 50 free-model requests remained; the evaluator used exactly 50 attempts and paused at the cap. The run-owned tenant records 94 successful free answers / 92,664 tokens / $0 reported OpenRouter cost and a $0.00129346 published-price Voyage estimate. No billing was enabled. Verify reset before resuming. |
| MCP HTTP/STDIO | PASS, local | Production HTTP auth and STDIO passed. NitroStudio Desktop v1.4.22 successfully executed a grounded `answer_question` through the existing STDIO project on Node 24.22.3. |
| Frontend/backend public availability | PARTIAL | Frontend root returned 200; unauthenticated backend/frontend API sessions returned the expected 401. Authenticated deployed health and workflows remain unverified. |
| Vercel project settings | BLOCKED | No local Vercel project links, CLI auth or control-plane access. Do not change existing deployment settings until reviewed. |
| NitroCloud MCP deployment | UNVERIFIED | No deployment status or URL was confirmed in this audit. |
| Full evaluation | PARTIAL | Retrieval and grounded answers are separate phases. The retrieval worker was last observed progressing. Grounded answers paused at 94 completed question/configuration rows. See [resume instructions](MILESTONE-6-RESUME.md). |
| Recording | PENDING | Use the mentor walkthrough below after authenticated deployed workflows pass. |

## NitroStudio desktop verification

Verified on 2026-12-02: NitroStudio was connected to `KnowledgeEngine-MCP-STDIO`; its child used Node 24.22.3 and started after the build used for the live `answer_question` test. The test left optional inputs blank, returned citations, and completed in 5,149 ms. A later local build recompiled unchanged MCP source; the existing child remained running, but no GUI reconnection after that rebuild was performed. Project configuration and credential entries were not changed.

1. Confirm the project directory is `E:\Nitrostack\Task fourth`; run `npm run build` there.
2. In NitroStudio, open **Other Project → STDIO** for the existing Knowledge Engine project. Select the absolute `node.exe` from the Node.js `24.22.3` installation as **Command** and the absolute `E:\Nitrostack\Task fourth\dist\mcp\stdio.js` path as its single argument. Set working directory to `E:\Nitrostack\Task fourth` if shown.
3. In Windows Credential Manager → **Windows Credentials**, verify the Generic Credential target is `KnowledgeEngine-MCP-STDIO`, username `Knowledge Engine`, and password is the existing authorized workspace key. Never place the key in the command or project configuration.
4. Reconnect. Confirm initialization, seven tools, three listed resources and one URI template. Run `list_collections` (read-only), then disconnect and confirm the process exits.
5. The live retest already passed with query `How does NitroStack help developers build MCP applications?`, collection `nitrostack-docs`, and all optional inputs left blank. It returned citations in 5,149 ms. If repeating it, first confirm the daily OpenRouter free quota has reset.
6. Record only pass/fail and timings; do not capture credentials. The connection and answer tool were verified on 2026-12-02; repeat only after changing the launcher, runtime, or credential entry.

## Remaining release blockers

Milestone 7 has prior lifecycle and metering evidence. The local browser now covers authenticated evaluation rendering and the upload path through parsing and validation for PDF, Markdown, HTML and TXT. Successful indexing and readback of all four through the browser, and authenticated deployed workflows, are still open. Run the four positive uploads under a disposable test tenant after retrieval verification and confirmation of free Voyage allowance. Verify indexed status, source ownership and metering before cleaning up the test tenant.

Milestone 8 still needs authenticated verification of the existing Vercel surfaces, a verified NitroCloud MCP endpoint and a recorded walkthrough. The dependency release gate also remains open. Both published Core channels require Zod 3 and the registry has no patched release in that range. Recheck upstream compatibility before updating the lockfile. [Test evidence](TEST-EVIDENCE.md)

- Obtain an upstream compatible Zod security fix for the installed NitroStack Core dependency, then rerun schema/MCP regressions.
- Verify the existing Vercel project settings and authenticated deployed workflows with authorized read-only account access and confirmed free usage headroom.
- Verify the production NitroCloud MCP deployment and complete the recorded real-system walkthrough.
- Let the existing Milestone 6 retrieval worker finish and verify its matrix. Resume grounded answers only after worker exit, a verified free-quota reset and approval.
- The full evaluation still needs multiple daily quota windows; do not exceed OpenRouter free limits.

## Manual Vercel verification (read-only)

Use an authenticated Vercel account with access to the existing projects `nitrostack-knowledge-engine` and `nitrostack-knowledge-backend`.

The Vercel CLI is not installed and the current browser session is not authenticated; the previous login flow reached GitHub sign-in, which was left untouched. To unblock read-only project inspection, sign in to Vercel in the browser with an account that can view both existing projects and provide the team/workspace slug. Do not send passwords, cookies, API tokens or screenshots containing secrets. Before any deployed API calls, confirm the projects have free-tier function headroom and no paid usage will accrue; otherwise we will keep testing local routes only.

1. Inspect each project and record its production domain, Git repository/branch, root directory, framework, build command, output configuration, runtime and deployment status.
2. Compare production environment-variable **names and set/missing state only** against `.env.example`; do not reveal or rotate values.
3. Confirm the frontend points to the existing backend or same-origin route. Do not edit project variables during the audit.
4. After free-tier headroom is confirmed, with the existing workspace key entered only into the frontend password field, verify Connect Workspace, Chat, exact Search (`createServer`), Collections/index status, Evaluation, and Usage. Chat/Search may call embedding or LLM providers; skip them until provider free quotas are confirmed. Check citations/source ownership and role-limited controls.
5. The backend `/api/health` route calls Voyage and OpenRouter. Call it only after free-tier and billing safety are confirmed; do not put the key in a URL, screenshot, shell argument or log.
6. Record the timestamp, deployment IDs and pass/fail outcome. Do not redeploy or alter environment variables without separate approval.

## Troubleshooting

| Symptom | Check |
|---|---|
| Atlas `ECONNREFUSED` on SRV lookup | Confirm Node 24.19+ with the patched Windows DNS resolver; use the pinned Node 24.22.3 runtime. Check Windows DNS/VPN/firewall through normal system settings. Do not add per-process DNS overrides. |
| MCP HTTP 401 | Include one valid `Authorization: Bearer` or `X-API-Key` header on initialization and every later request. If both are present, values must match. Static API key forwarding is a NitroStudio client limitation on the affected HTTP path; use the supported STDIO launcher or a client version that forwards credentials. |
| STDIO exits before initialize | Check Node 24.22.3+, working directory, launcher path and the `KnowledgeEngine-MCP-STDIO` Windows Generic Credential. Never put the password in command arguments or project config. |
| Document remains pending | Check both `knowledge_text` and `knowledge_vector` states. Indexing is asynchronous. A failed first ingestion is now visible as `failed`; retry with the same content after correcting the provider/network issue. |
| Provider 429 | Stop unnecessary requests, honor `Retry-After`, and resume the checkpointed evaluation after quota resets. Do not switch to a paid model to bypass the limit. |
| Vercel API returns 401 | This is expected without workspace auth. A 200 frontend page and a 401 API response do not establish authenticated provider health. |
| Citation is missing | Confirm retrieval confidence meets `CONFIDENCE_THRESHOLD`; the answer layer intentionally abstains below it. |
| NitroStudio shows `Tool execution failed` for `answer_question` | Rebuild and reconnect the updated STDIO server. An empty optional model field is accepted and selects the configured default; run the answer retest only after confirming provider quota and billing safety. |

## Mentor walkthrough script

Record this only after the deployed authenticated checks pass. Use a real indexed docs page and the normal user workspace; keep all credentials out of the recording.

1. Show the workspace connection and the five pages: Chat, Search, Collections, Evaluation and Usage.
2. Ask “How does NitroStack help developers build MCP applications?” and open every citation to its source passage.
3. Search the exact identifier `createServer`; compare vector/hybrid and reranking controls without unnecessary provider calls.
4. Show a real document's indexing status, collection, source URL and chunk count. If an admin workspace is available, ingest and re-ingest an unchanged real URL to demonstrate idempotency.
5. Show real stored evaluation/usage rows; explain the current saved partial evaluation checkpoints and that the full matrix is still in progress.
6. Show MCP tool discovery and a read-only `list_collections` result through NitroStudio STDIO. Do not claim the NitroStudio HTTP Static API Key path works unless that desktop flow is actually verified.
7. Demonstrate a reader's denied mutation and the absence of a foreign workspace's documents/citations using approved isolated test workspaces.
8. End with the PRD compliance matrix and blockers; do not present partial Milestone 6 or missing deployment evidence as passed.
