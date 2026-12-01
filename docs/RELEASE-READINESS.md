# Release readiness, troubleshooting and walkthrough

## Readiness checklist

| Area | Status | Evidence / next action |
|---|---|---|
| Unit/type/build/lint | PASS | 6 unit tests, TypeScript check, production build and configured Next.js ESLint pass locally. |
| Dependency security | PARTIAL / BLOCKER | Critical `cross-spawn` fixed with compatible 7.1.0 override. Two high findings remain for Zod 3 through NitroStack Core; the patched Zod version is a major upgrade outside the SDK's declared range. |
| Atlas | PASS, scoped | Existing application DB responds; two app indexes on `chunks` are READY/queryable. Other databases and cluster-wide index inventory were not inspected. |
| Workspace security | PASS | Real auth, RBAC, tenant/visibility predicates and foreign-session checks passed over HTTP MCP, STDIO and REST. |
| Provider usage | PARTIAL | OpenRouter free tier confirmed with 48/50 daily free requests remaining after the current tests. Voyage app telemetry is low, but the account-level remaining token allocation and billing status require its dashboard. |
| MCP HTTP/STDIO | PASS, local | Production HTTP startup/auth and STDIO init/tools/resources/read-only tool calls passed. NitroStudio GUI was not reopened during this audit. |
| Frontend/backend public availability | PARTIAL | Frontend root returned 200; unauthenticated backend/frontend API sessions returned the expected 401. Authenticated deployed health and workflows remain unverified. |
| Vercel project settings | BLOCKED | No local Vercel project links, CLI auth or control-plane access. Do not change existing deployment settings until reviewed. |
| NitroCloud MCP deployment | UNVERIFIED | No deployment status or URL was confirmed in this audit. |
| Full evaluation | PENDING | See [PRD compliance](PRD-COMPLIANCE.md) and [test evidence](TEST-EVIDENCE.md); resume only with confirmed free provider quotas. |
| Recording | PENDING | Use the mentor walkthrough below after authenticated deployed workflows pass. |

## NitroStudio desktop reconnection checklist

The local STDIO connection passed through the real Windows Credential Manager-backed launcher, but the NitroStudio GUI was not opened in this audit. Reconnect manually after rebuilding the current checkout:

1. Confirm the project directory is `E:\Nitrostack\Task fourth`; run `npm run build` there.
2. In NitroStudio, open **Other Project → STDIO** for the existing Knowledge Engine project. Select the absolute `node.exe` from the Node.js `24.22.3` installation as **Command** and the absolute `E:\Nitrostack\Task fourth\dist\mcp\stdio.js` path as its single argument. Set working directory to `E:\Nitrostack\Task fourth` if shown.
3. In Windows Credential Manager → **Windows Credentials**, verify the Generic Credential target is `KnowledgeEngine-MCP-STDIO`, username `Knowledge Engine`, and password is the existing authorized workspace key. Never place the key in the command or project configuration.
4. Reconnect. Confirm initialization, seven tools, three listed resources and one URI template. Run `list_collections` (read-only), then disconnect and confirm the process exits.
5. After Voyage free balance and billing safety are verified, call `answer_question` with query `How does NitroStack help developers build MCP applications?`, collection `nitrostack-docs`, and leave the optional model field empty. Confirm an answer or an intentional `NOT_FOUND` response with citations where applicable. The empty model now selects the configured default. This call uses Voyage and may use OpenRouter.
6. Record only pass/fail and timings; do not capture credentials. Desktop GUI status stays pending until these actions are performed.

## Remaining release blockers

- Obtain an upstream compatible Zod security fix for the installed NitroStack Core dependency, then rerun schema/MCP regressions.
- Verify the existing Vercel project settings and authenticated deployed workflows with authorized read-only account access and confirmed free usage headroom.
- Verify the production NitroCloud MCP deployment and complete the recorded real-system walkthrough.
- Run the full Milestone 6 matrix only after Voyage account-wide free balance and billing safety are verified.
- Verify successful failed-ingestion recovery only after Voyage account-wide free balance and billing safety are verified. The current real-Atlas test confirmed failed persistence, retry eligibility and cleanup without sending a provider request.

## Manual Vercel verification (read-only)

Use an authenticated Vercel account with access to the existing projects `nitrostack-knowledge-engine` and `nitrostack-knowledge-backend`.

The current browser session is not authenticated to Vercel; its login flow reached GitHub sign-in, which was left untouched. To unblock read-only project inspection, sign in to Vercel in the browser with an account that can view both existing projects and provide the team/workspace slug. Do not send passwords, cookies, API tokens or screenshots containing secrets. Before any deployed API calls, confirm the projects have free-tier function headroom and no paid usage will accrue; otherwise we will keep testing local routes only.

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
5. Show real stored evaluation/usage rows and explain that the full 100-question comparison remains pending until free quotas are confirmed.
6. Show MCP tool discovery and a read-only `list_collections` result through NitroStudio STDIO. Do not claim the NitroStudio HTTP Static API Key path works unless that desktop flow is actually verified.
7. Demonstrate a reader's denied mutation and the absence of a foreign workspace's documents/citations using approved isolated test workspaces.
8. End with the PRD compliance matrix and blockers; do not present partial Milestone 6 or missing deployment evidence as passed.
