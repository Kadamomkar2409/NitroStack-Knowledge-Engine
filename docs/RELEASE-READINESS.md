# Release readiness, troubleshooting and walkthrough

## Readiness checklist

| Area | Status | Evidence / next action |
|---|---|---|
| Unit/type/build/lint | PASS | Eleven tests, TypeScript, configured ESLint, MCP compilation and both Next.js production build configurations passed. |
| Dependency security | PARTIAL / BLOCKER | Critical `cross-spawn` fixed with compatible 7.1.0 override. Two high findings remain for Zod 3 through NitroStack Core; the patched Zod version is a major upgrade outside the SDK's declared range. |
| Atlas | PASS, scoped | Existing application DB responds; two app indexes on `chunks` are READY/queryable. Other databases and cluster-wide index inventory were not inspected. |
| Workspace security | PASS | Real auth, RBAC, tenant/visibility predicates and foreign-session checks passed over HTTP MCP, STDIO and REST. |
| Provider usage | PARTIAL | Read-only OpenRouter metadata confirmed 50 free-model requests remained; the evaluator used exactly 50 attempts and paused at the cap. The run-owned tenant records 94 successful free answers / 92,664 tokens / $0 reported OpenRouter cost and a $0.00129346 published-price Voyage estimate. No billing was enabled. Verify reset before resuming. |
| MCP HTTP/STDIO | PASS, local | Production HTTP auth and STDIO passed. NitroStudio Desktop v1.4.22 successfully executed a grounded `answer_question` through the existing STDIO project on Node 24.22.3. |
| Frontend/backend public availability | PARTIAL | Both production domains passed authenticated session, collection, document, evaluation and usage reads. Chrome rendered production Collections, Evaluation and Usage. Inference, uploads and provider health remain open. |
| Vercel project settings | REVIEW REQUIRED | Authenticated project and deployment reads found different revisions and a backend built from the repository root with Next.js. See the deployment evidence below before approving a push to main. |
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
- Approve the intended Vercel project roots, framework settings, runtime and Git deployment behavior. Recheck these against the next approved deployment.
- Verify the production NitroCloud MCP deployment and complete the recorded real-system walkthrough.
- Let the existing Milestone 6 retrieval worker finish and verify its matrix. Resume grounded answers only after worker exit, a verified free-quota reset and approval.
- The full evaluation still needs multiple daily quota windows; do not exceed OpenRouter free limits.

## Manual Vercel verification (read-only)

Use an authenticated Vercel account with access to the existing projects `nitrostack-knowledge-engine` and `nitrostack-knowledge-backend`.

The isolated review used an existing CLI session and read-only project, deployment and billing metadata. Both project defaults reported Node 26.x and no explicit root directory. Both projects had the five required server configuration names set. The frontend production configuration listed `BACKEND_URL` as missing. Name presence alone does not establish which rewrite was compiled in a past CLI build.

| Production alias | Active deployment snapshot | Follow-up |
| --- | --- | --- |
| nitrostack-knowledge-engine.vercel.app | `dpl_2hCWtm44gXb1fhNNHK76b4joKS3y`, CLI, READY, `c1b97a4`, Next.js, Node setting 24.x. The project did not report a Git repository link. | Decide how this project will track the approved revision. For split routing, supply the intended HTTPS backend origin at build time. |
| nitrostack-knowledge-backend.vercel.app | `dpl_9oeAC88sRfmxK7YxSHUa1DUNjGfQ`, Git main, READY, `281f264`, Next.js, repository root, Node setting 26.x. | For the standalone handler, select `backend/`, the applicable Node functions preset and Node 24.x. Confirm the effective function runtime and routes after an approved deployment. |

### Vercel correction and approval order

The backend project has a GitHub link to this repository with production branch `main`, Root Directory unset, framework preset unset and no install, build or output overrides. Its Git deployment at `281f264` therefore selected the root `vercel.json`, which explicitly requests Next.js. The root package also depends on Next.js. The build log confirms Next.js 16.4.6, a Next.js build and the generated `/api/[...route]` handler. The standalone manifest, package and `api/dispatch.ts` live one directory lower. A successful authenticated GET on the backend domain is possible in either architecture because both routes call the shared handler. The build log also confirms that the package engine selected Node 24.x over the project default of 26.x. [Vercel build roots](https://vercel.com/docs/builds/configure-a-build) and [Node version precedence](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)

1. **Approve release behavior before any push.** The deployed commit has no Git deployment exclusion. The proposed branch sets `git.deploymentEnabled.main` to `false` in both possible project roots so production releases can be approved separately. This rule applies to Git-triggered deployments of main. Preview branches, CLI deployments and deploy hooks have separate triggers. For the first push, review the incoming manifests, selected root and any other release automation. Keep the push on hold if an unexpected deployment would be unacceptable and trigger behavior is uncertain. [Vercel Git configuration](https://vercel.com/docs/project-configuration/git-configuration)
2. **Approve backend settings.** In the existing backend project, set Root Directory to `backend`, Framework Preset to **Other** and Node.js Version to **24.x**. Leave install, build and output overrides unset. Preserve the existing Git repository, production branch and domain. These build settings apply on a subsequent deployment. Verify the five server configuration names in the intended environment; retain their existing secret values.
3. **Approve frontend settings.** Keep the repository root, select **Next.js**, and align the project Node default to **24.x**. Set production build variable `BACKEND_URL` to `https://nitrostack-knowledge-backend.vercel.app`. Keep the current CLI release workflow and Git link state. A future change to Git-managed frontend releases is a separate decision.
4. **Approve and validate the backend candidate first.** Use a preview from the intended revision and project. Check build output for the standalone `api/dispatch` Node function, verify the rewrite for `/api/session`, and inspect the selected Node version. Expect 401 anonymously, then a matching tenant on an authorized session and an array at `/api/eval/runs`. Perform the authenticated checks only in an environment approved for that workspace. Verify the frontend preview with an explicitly scoped HTTPS preview backend origin. Check the API read through the frontend against the backend logs. Use a production-target build with production configuration for the actual release.
5. **Approve production cutover and rollback.** Capture both currently serving deployment IDs immediately before cutover. Release the verified backend first and repeat the read checks, then release the frontend built for the production backend origin and repeat them through the frontend. If the cutover fails, restore the previous frontend deployment if switched, then restore the previous backend deployment. Rollback of an alias does not revert project settings; review them before retrying.

For local integration, first confirm the Milestone 6 worker has exited, its verifier passed all 1,200 retrieval scores and twelve configurations, and its generated report and evidence are saved on main. On merge approval, merge `milestone-8-isolated` into the existing main history. Reconcile both sets of evidence in shared Markdown files and rerun unit, type, lint, build, audit and transport checks. Obtain separate push approval after reviewing the Git deployment trigger. Keep the worktree until integration has succeeded and the owner confirms removal.

1. Inspect each project and record its production domain, Git repository/branch, root directory, framework, build command, output configuration, runtime and deployment status.
2. Compare production environment-variable **names and set/missing state only** against `.env.example`; do not reveal or rotate values.
3. Confirm the frontend points to the existing backend or same-origin route. Do not edit project variables during the audit.
4. After free-tier headroom is confirmed, verify Connect Workspace, Collections, Evaluation and Usage. Record the active revision and which domain served each request. Reserve Chat, Search, provider health and fresh uploads for an approved provider window.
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

For NitroCloud verification, obtain the existing app's MCP endpoint from its overview and check the revision in MCP Deployments. Confirm HTTPS, anonymous denial, authenticated initialization, seven-tool discovery, and a workspace-scoped collection read. Record the endpoint and revision in the README when verified. [NitroCloud apps](https://docs.nitrostack.ai/docs/cloud/apps)

For the recording, note the frontend, API and MCP deployment revisions and UTC time. Connect before starting capture, keep the credential field and developer tools off camera, and play back the saved video to check the source citations and credential privacy before sharing.

Record this only after the deployed authenticated checks pass. Use a real indexed docs page and the normal user workspace; keep all credentials out of the recording.

1. Show the workspace connection and the five pages: Chat, Search, Collections, Evaluation and Usage.
2. Ask “How does NitroStack help developers build MCP applications?” and open every citation to its source passage.
3. Search the exact identifier `createServer`; compare vector/hybrid and reranking controls without unnecessary provider calls.
4. Show a real document's indexing status, collection, source URL and chunk count. If an admin workspace is available, ingest and re-ingest an unchanged real URL to demonstrate idempotency.
5. Show real stored evaluation/usage rows; explain the current saved partial evaluation checkpoints and that the full matrix is still in progress.
6. Show MCP tool discovery and a read-only `list_collections` result through NitroStudio STDIO. Do not claim the NitroStudio HTTP Static API Key path works unless that desktop flow is actually verified.
7. Demonstrate a reader's denied mutation and the absence of a foreign workspace's documents/citations using approved isolated test workspaces.
8. End with the PRD compliance matrix and blockers; do not present partial Milestone 6 or missing deployment evidence as passed.
