# NitroStack Knowledge Engine

A Next.js React workspace and a Node.js REST API for searching documentation, asking questions with citations, ingesting files and documentation URLs, inspecting evaluation runs, and tracking provider usage.

```mermaid
flowchart LR
  Browser[React workspace] --> API[Node.js REST API]
  API --> Core[Shared TypeScript core]
  Client[MCP client] --> MCP[NitroStack MCP server]
  MCP --> Core
  Jobs[Local crawl and evaluation jobs] --> Core
  Core --> Atlas[(MongoDB Atlas)]
  Core --> Voyage[Voyage embedding and reranking]
  Core --> Router[OpenRouter]
```

## Run locally

Use a current Node.js 24 LTS release. `.node-version` pins the tested runtime for version managers that read it. On Windows, use Node.js 24.19.0 or later within the 24.x line for the c-ares fix that lets Atlas SRV lookups use the configured system DNS. After switching runtimes, check `node --version` in the terminal that starts the server. [Node.js Windows DNS fix](https://nodejs.org/en/blog/release/v24.19.0)

Configure server variables from [.env.example](.env.example) in `.env.local`. The required variables are `MONGODB_URI`, `MONGODB_DB`, `VOYAGE_API_KEY`, `OPENROUTER_API_KEY`, and `LLM_MODEL`. The MongoDB database user must be able to manage search indexes for initial setup. `VOYAGE_API_BASE` defaults to the Atlas Model API. Set it to the legacy Voyage endpoint if you have a legacy Voyage key.

```sh
npm ci
npm run setup
npm run crawl -- https://docs.nitrostack.ai/docs/getting-started/overview
npm run dev:web
```

Open [the workspace](http://localhost:3000) and use **Connect workspace** with the key in the ignored `.env.tenant-nitrostack` file created by setup. Only key hashes are stored in Atlas. The web UI keeps the entered workspace key for its browser tab session.

Run `npm run crawl` to read the NitroStack sitemap. `CRAWL_LIMIT` limits the number of pages and `CRAWL_DELAY_MS` controls pacing. The crawler can be restarted. An identical document version is skipped. The current official documentation domain is [docs.nitrostack.ai](https://docs.nitrostack.ai/). Single page ingestion accepts that site's documentation URLs. Uploads accept Markdown, HTML, text, and PDFs with readable text, up to 3 MB. Uploads with the same filename in the same collection update the document.

## API

All endpoints use `Authorization: Bearer <workspace API key>`. The browser uses the same origin as the API.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/session` | Identify the workspace and list configured answer models |
| GET | `/api/health` | Check Atlas, the search indexes, Voyage, and OpenRouter |
| POST | `/api/search` | Retrieve passages using vector or hybrid search |
| POST | `/api/answer` | Generate and validate a cited answer |
| GET | `/api/collections` | List authorized collections and their counts |
| GET | `/api/documents` | List authorized documents |
| POST | `/api/ingest` | Add or update a page or uploaded document as an admin |
| GET | `/api/documents/{id}/status` | Check whether the active version is indexed |
| DELETE | `/api/documents/{id}` | Delete a document as an admin |
| GET | `/api/sources/{id}` | Read an authorized source by document or chunk ID |
| GET | `/api/eval/runs` | Read stored evaluation runs |
| GET | `/api/usage` | Read token and cost totals by provider and model |

Search accepts `query`, `collection`, `topK`, `mode`, `rerank`, `rerankModel`, `candidates`, and `exact`. Optional `filters` accepts `sourceType` and `version`. Answers also accept a configured `model`. Hybrid uses reciprocal rank fusion over Atlas text and vector search. Both indexes filter by tenant and role. Results are checked against the current document version before they are returned. Index freshness is asynchronous and visible as `pending` until Atlas confirms both indexes can see the active version.

## Run the MCP server locally

Run `npm run dev` for the MCP server with automatic restart on TypeScript changes. Connect a Streamable HTTP MCP client to `http://127.0.0.1:3001/mcp`. Set `MCP_PORT` or run `npm run dev -- --port 3101` to choose another port. `npm run mcp` starts the same server without a watcher. Press Ctrl+C to shut it down.

The HTTP entry points load `.env.local` for provider settings and read the setup-generated NitroStack tenant key into `NITROSTACK_TENANT_API_KEY` when it is available. Existing process variables take precedence. Supply the workspace credential on every HTTP MCP request, including initialization. The same workspace credentials and permissions apply to REST and MCP.

The server exposes `search_knowledge`, `answer_question`, `get_source`, `list_collections`, `ingest_document`, `delete_document`, and `get_usage`. `get_source` takes a `documentId` or `chunkId`. `get_usage` accepts `period` in days (7, 30, or 90). Admins can ingest a NitroStack docs `url` or an inline `file` with `name` and `base64` fields. NitroStack's HTTP JSON body limit applies to inline uploads. The REST upload route supports larger files up to 3 MB.

On Windows, run `npm run build:mcp` and then `npm run test:mcp:live` with the patched Node runtime, the provisioned default vault credential, and a free local port (`MCP_SECURITY_PORT`, default 3104). The suite creates two run-specific Atlas workspaces, two admins, and one reader. It uses session-scoped Windows vault entries and real docs pages to check HTTP MCP, STDIO MCP, and REST isolation. Voyage calls are spaced at least 22 seconds apart. A passing run removes only its own Atlas and vault records. On a failed run, the output identifies the Atlas test namespace for inspection; the suite removes its own temporary vault entries on exit.

### NitroStudio production mode

Run `npm run build` to compile the MCP server and build the Next.js app. Then run `npm start` to launch the compiled MCP server. `npm run start:prod` launches that same build and is the command NitroStudio uses after `npm run build` in **Nitro HTTP (Production)** mode. `npm run build:mcp` compiles just the MCP server. Run `npm run start:web` to serve the built Next.js app.

The production endpoint is `http://127.0.0.1:3000/mcp` by default. To use a different port, pass `npm start -- --port 3100` or set `MCP_SERVER_PORT`, `PORT`, or `MCP_PORT` in that order of precedence. To run the Next.js app alongside production MCP on port 3000, use `npm run dev:web -- --port 3101` or `npm run start:web -- --port 3101` for the web app.

Streamable HTTP accepts `X-API-Key: <workspace API key>` and `Authorization: Bearer <workspace API key>` on every MCP request. If both headers are present, they must contain the same key. NitroStudio's affected production launcher omits the saved Static API Key during initialization. That client requires an update before its saved key can authenticate on this launch path. [NitroStudio authentication](https://docs.nitrostack.ai/docs/studio/authentication)

With the production MCP server running on its default port, run `npm run test:mcp:auth` to verify both header formats, rejected credentials, initialization, tool discovery, and a read-only `list_collections` call against Atlas.

### NitroStudio STDIO on Windows

Provision a Generic Credential in **Windows Credential Manager → Windows Credentials** under the Windows account that runs NitroStudio. Use `KnowledgeEngine-MCP-STDIO` as the address, `Knowledge Engine` as the username, and the existing workspace API key as the password. Choose a key whose Atlas role grants only the workspace access intended for that Windows user session.

Build with `npm run build:mcp` and open **Other Project → STDIO** in NitroStudio. Set **Command** to the absolute path to `node.exe` (Node.js 24.22.3 or newer within Node.js 24). Supply the absolute path to `dist\mcp\stdio.js` as one argument. Set the working directory to the project root if the dialog asks for it. Leave authentication and environment override fields empty.

The launcher reads the Windows vault entry at startup and checks its SHA-256 hash against Atlas before opening STDIO and before dispatching each request. A missing or invalid key stops the process. Other processes with access to that Windows user's credential set can read a Generic Credential, so provision it only for an account whose processes you trust. Starting under NitroStudio supplies the MCP pipes. The workspace credential supplies authorization. Restart the STDIO connection after replacing or removing its vault entry.

Run `node tests/mcp-stdio.live.ts` with the pinned runtime to check STDIO initialization, discovery of the seven tools, authorized Atlas `list_collections`, and shutdown when the client closes its input pipe. Before provisioning, append `--expect-missing` to verify rejection before initialization.

Run `npm run lint` for the Next.js frontend and `npm test` for local unit tests. With the pinned Node.js runtime, `npm run test:frontend:readonly:live` verifies the authenticated frontend route handlers using read-only Atlas calls; it deliberately skips provider-backed health checks. The real-Atlas failed-ingestion persistence check is `npm run test:ingest:failure:live`; it uses an isolated temporary tenant and a real docs page, and fails before sending a Voyage request. Successful provider-backed retry testing still requires confirmed free Voyage balance and billing safety.

## Verify and evaluate

```sh
npm test
npm run check
npm run build
npm run evaluate -- eval/milestone-6-questions.json --full-approved
```

On Windows, build with `npm run build:mcp`, then run `node tests/mcp-retrieval.live.ts` with the patched runtime and the provisioned STDIO vault credential. The live Milestone 3 test uses the existing `nitrostack-docs` corpus and checks vector search, hybrid search, both Voyage rerankers, and a version with fewer candidates than requested. A successful run makes 14 paced Voyage calls across nine searches and records their normal usage in Atlas. It does not change the indexed corpus. Reported latency includes test pacing, with provider time shown separately.

Milestone 6 labels are in [eval/milestone-6-questions.json](eval/milestone-6-questions.json): 100 real-document questions split into 25 exact, 25 semantic, 20 paraphrased, 10 Spanish/Hindi cross-lingual, and 20 cross-tenant adversarial cases. The smoke run resolves every URL and section label to an active Atlas document and chunk before calling either provider. It makes temporary test workspace copies of real indexed documents, reuses existing voyage-4 vectors, verifies an authorized cited answer and cross-tenant denial, stores the measured run, and removes the temporary workspaces, chunks, documents, usage rows, questions, and vault credential.

Run the smoke benchmark on the patched Node.js 24 runtime with `node --env-file-if-exists=.env.local --import tsx scripts/evaluate-smoke.ts`. It performs only one measured reranked answer and one cross-tenant owner control plus denial check. It does not run the full evaluation matrix.

Only after separate full-run approval, provision run-owned tenant workspaces and three model-specific copies with `EVAL_RUN_ID=<24 lowercase hex>` and `npm run evaluate:prepare -- --prepare-approved`. Voyage-4 copies reuse the existing vectors; Lite and Large copies are freshly embedded from the real stored chunks and remain isolated by tenant, collection, and model filters in the existing Atlas indexes. Provisioning writes only credential hashes to Atlas and places the generated workspace credentials in Windows Credential Manager. Then set `EVAL_RUN_ID`, `EVAL_CREDENTIAL_TARGET=KnowledgeEngine-MCP-STDIO-Test-<run>-a`, `EVAL_FOREIGN_TENANT_ID=m6-<run>-b`, and `EVAL_COLLECTION=m6-<run>`; invoke `npm run evaluate -- --full-approved`. Both commands require explicit approval flags, so the smoke script cannot accidentally start the paid setup or benchmark. The evaluator checkpoints every question/config/model in Atlas so the same run ID can resume. It uses the Windows Credential Manager runtime to get the workspace key hash; it never reads a tenant key file. Voyage requests are paced at least 22 seconds apart with 429 backoff. OpenRouter requests are paced below the documented free-model rate and stop at the key's daily quota; rerun the same run ID after the quota resets. The current key has fewer than 960 requests remaining, so the worst-case answer matrix will span multiple daily quotas. The report command reads stored runs for the currently authenticated workspace: `npm run evaluate:report`.

Every stored full run records the corpus model, retrieval configuration, Recall@10, nDCG@10, grounded-answer and citation-ownership accuracy, cross-tenant refusal/leakage, p50/p95 latency, measured provider usage/cost, index freshness, update/delete propagation, and 1,000/10,000-query monthly cost scenarios. Lifecycle values are measured in the run-owned workspaces and never inferred from estimates.

Metered OpenRouter costs come from its usage response. Voyage cost estimates use its reported token usage and published list prices. Bills can differ due to included usage or geographic pricing. [Voyage pricing](https://docs.voyageai.com/docs/pricing)

## Deploy to Vercel

The standalone API is available at [nitrostack-knowledge-backend.vercel.app](https://nitrostack-knowledge-backend.vercel.app).

The frontend is available at [nitrostack-knowledge-engine.vercel.app](https://nitrostack-knowledge-engine.vercel.app).

1. From this repo root, run `npx vercel login` and `npx vercel link`.
2. Add the required server variables to the project environment in Vercel. Keep service keys and database credentials in Secret environment variables.
3. Run `npx vercel deploy` to create a preview or `npx vercel deploy --prod` to publish to the production domain.
4. Open the returned URL and check `/api/health` with a workspace key. Confirm that the selected Atlas cluster permits connections from the deployment's network.

The root project uses the Next.js preset. The standalone Node.js backend deploys from `backend/` as a separate Vercel project. Both entry points share the HTTP handler and core in `backend/core/`. Run bulk crawling and evaluation outside Vercel request handlers. [Vercel CLI deployment](https://vercel.com/docs/projects/deploy-from-cli)

To redeploy the standalone API, configure the server variables on its Vercel project and run the following from the repo root.

```sh
npx vercel deploy backend --prod --project nitrostack-knowledge-backend
```

Set `BACKEND_URL` in the frontend's `.env.local` to the backend origin. Next.js forwards local `/api/*` requests to that origin when the variable is set.

The shared core uses externally generated Voyage embeddings. The full 100-question benchmark harness and report generation are implemented, but the 12-configuration full run is still pending free-quota verification and execution. Automated Atlas embeddings are not used. The current repository and deployment audit, requirement matrix, test evidence, remaining blockers and mentor walkthrough are in [PRD compliance](docs/PRD-COMPLIANCE.md), [test evidence](docs/TEST-EVIDENCE.md), [architecture and adoption](docs/ARCHITECTURE-AND-ADOPTION.md), and [release readiness](docs/RELEASE-READINESS.md).
