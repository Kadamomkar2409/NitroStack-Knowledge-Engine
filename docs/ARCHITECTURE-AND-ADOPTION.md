# Architecture and company-template adoption

## Current system

```mermaid
flowchart LR
  Browser[Next.js workspace] -->|same-origin API or BACKEND_URL| REST[Node REST API]
  REST --> Core[Shared backend/core services]
  MCP[MCP HTTP or STDIO client] --> MCPServer[NitroStack MCP server]
  MCPServer --> Core
  Jobs[Local crawl and evaluation scripts] --> Core
  Core --> Atlas[(MongoDB Atlas)]
  Core --> Voyage[Voyage embeddings and reranking]
  Core --> OpenRouter[Grounded answer model]
```

`backend/core/` owns Atlas access, workspace authentication, ingestion, chunking, retrieval, answer generation, provider calls and usage accounting. REST routes in `backend/core/http.ts` and NitroStack tools in `mcp/tools.ts` call those same services. `mcp/server.ts` authenticates every HTTP request and binds sessions to the key hash; `mcp/stdio.ts` retrieves the Windows Credential Manager entry and revalidates its hash before each message. The Next.js UI calls the authenticated REST surface; provider and Atlas credentials never go to the browser.

The repo root is the Next.js frontend plus MCP server. `backend/` is the separate Vercel Node API project and imports the shared TypeScript core. Crawl and evaluation jobs run outside request handlers. The Atlas `chunks` collection contains externally generated Voyage vectors and is queried by the existing `knowledge_vector` and `knowledge_text` indexes; evaluation namespaces are isolated by tenant, collection and embedding-model filters.

## Clone and configure

1. Install a current patched Node.js 24 release; use `.node-version` and verify `node --version` in the same shell.
2. Run `npm ci` at the repository root.
3. Copy variable names from `.env.example` into a local `.env.local`. Supply MongoDB Atlas, Voyage and OpenRouter values through local secure configuration. Do not put provider keys in browser configuration.
4. Run `npm run setup` once with an Atlas database user allowed to create the two required search indexes. It creates/validates application indexes and provisions a workspace key. Setup stores the local development key in the ignored `.env.tenant-nitrostack`; provision it separately in Windows Credential Manager for STDIO, and use a server-side secret manager for deployed services. Only its hash belongs in Atlas.
5. Run `npm run crawl` with the approved documentation origin or ingest one real document from the Collections page. Check `/api/documents/{id}/status` until both Atlas indexes report indexed.
6. Run `npm run dev` for MCP HTTP, or configure NitroStudio STDIO to launch `dist/mcp/stdio.js` with Node 24.22.3+ and the Windows Credential Manager entry described in README.
7. Start the web app with `npm run dev:web`. The browser always calls same-origin REST routes. Set `BACKEND_URL` before building to forward those routes to a separate backend over HTTPS. HTTP is supported for local loopback testing.

### Configuration by surface

| Surface | Configuration and verification |
| --- | --- |
| Split Next.js frontend | Supply the trusted backend origin through `BACKEND_URL` at build time. Check the same-origin session endpoint through the frontend. Atlas and provider keys belong on the backend. |
| Standalone API or bundled REST | Supply `MONGODB_URI`, `MONGODB_DB`, `VOYAGE_API_KEY`, `OPENROUTER_API_KEY` and `LLM_MODEL` on the server. Keep optional model, retrieval and chunking settings consistent with the indexed corpus. |
| Hosted MCP HTTP | Use the same shared-core settings as REST. Configure the bind interface through `MCP_HOST` and use the assigned service port. Only expose the authenticated service behind trusted TLS ingress. |
| NitroStudio STDIO | Build the MCP entry point before launch. Run Node from the project root and use the documented Windows Credential Manager target for the workspace. |

For another company, provision its database and tenant intentionally. Setup creates indexes and can issue an admin credential. A fresh checkout or worktree for an existing installation only needs dependency installation and a build for offline checks. Keep the company's source allowlist explicit and confirm tenant filters, role restrictions and source ownership with its own real documents before onboarding users.

Production scripts are `npm run build`, `npm start` and compatibility alias `npm run start:prod`. The MCP server and Next app share the root package; the API project uses `backend/package.json` and `backend/vercel.json`.

## Adapt the core for another product

- **Internal knowledge assistant:** retain `tenantId`, workspace roles, collection and visibility filters; replace the allowed source origin and ingestion metadata rules for the internal docs.
- **Customer-support knowledge:** keep customer documents in isolated workspaces and make roles/visibility explicit for agents versus end users.
- **Enterprise document Q&A:** add source parsers in `backend/core/ingest.ts`, retain stable document IDs/checksums and avoid changing active documents until the new version is staged.
- **MCP-powered workflows:** add tools/resources in `mcp/tools.ts` using the existing shared service functions; keep REST and MCP behavior on the same core.

Keep provider selection in environment configuration, data access in `backend/core/`, and transport-specific auth/serialization at the REST/MCP boundaries. Add real-service integration coverage before changing Atlas filters, document identity/checksum rules, answer citations or session binding.

## Template limits to resolve before production adoption

- The full 100-question × 12-configuration benchmark is checkpointed but incomplete; see [resume instructions](MILESTONE-6-RESUME.md).
- The Vercel audit verified authenticated production reads. The active backend deployment uses the repository root and Next.js. Review the standalone API root and Node version before the next release. [Deployment evidence](RELEASE-READINESS.md)
- The README documents NitroCloud as a target, but the current audit did not verify a NitroCloud MCP deployment.
- Dependency audit reports two high Zod findings through NitroStack Core; no compatible published Zod 3 patch is available. See [test evidence](TEST-EVIDENCE.md).
- Upload-format validation and live provider 429 recovery remain outstanding. Real failed-ingestion persistence/recovery and redaction are verified; see [test evidence](TEST-EVIDENCE.md).

A separate clean local clone at commit 2e30d64 installed all 426 root packages with npm ci --offline --no-audit --no-fund and passed npm run build without the project's ignored environment files. This verifies installation and compilation from the lockfile. Runtime integration still needs the documented credentials and services.
