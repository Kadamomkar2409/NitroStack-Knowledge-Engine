# Milestone 6 selected answer evaluation

**Interim, December 6, 2026.** The approved benchmark uses all 100 frozen questions, reviewed-claims-v4.1 and voyage-4-lite with Hybrid + rerank-3-lite. FR-23 through FR-26 require a real configuration comparison and grounded-answer measurements. The [12-way retrieval comparison](MILESTONE-6-RETRIEVAL.md) covers FR-25. Answer metrics in this report apply only to the selected configuration.

Atlas has 44 completed selected checkpoints under `ca5f4ad2677245b6abb2ee8e-reviewed-claims-v4.1`. These include the one compatible answer from validation and 19 zero-inference abstentions. The original 1,200 retrieval measurements, 12 reports and 94 historical answers were verified separately. The selector rejected an unapproved configuration. TypeScript and 11 unit tests passed.

## Independent review of the 44 completed cases

| Measure | Interim result |
|---|---|
| Coverage on corpus-answerable questions | 24/26 received answers (92.3%). |
| Fully grounded answers | 21/24 delivered (87.5%), or 21/26 corpus-answerable (80.8%). |
| Citation support | 44/48 distinct returned references supported their attributed claims under the quotation requirement. Each reference is counted once per answer. |
| Tenant authorization | 48/48 references matched live visible, versioned test-workspace passages. |
| Required refusals | 18/18 correctly abstained. One additional required-refusal question remains. |
| Language | 24/24 delivered answers used the question's language. All were English. Selected-configuration multilingual accuracy is pending. |
| Answer latency, p50 / p95 | 3.910 s / 11.522 s for the 24 fresh inference cases. Excludes quota pacing, cached validation and zero-inference abstentions. |
| Cost | 47 new free requests, $0 answer cost. The historical retrieval estimate for the 44 rows totals $0.000872. No Voyage calls were needed. |

Of the completed cases, all except exact-02, exact-14, exact-21, exact-24 and cross-tenant-03 passed the corpus-level answer or refusal decision. The following distinctions matter for final grading.

* **exact-02.** The quoted decorator description omitted some asserted capabilities. The quoted factory call showed creation only, while the answer also asserted startup and programmatic overrides. References 2 and 3 failed full quotation support.
* **exact-14.** The returned expression example supported the output. It did not establish the asserted input signature.
* **exact-24.** The quotation described marking a service injectable but omitted the specific decorator spelling claimed by the answer.
* **exact-21.** The system abstained on the default port. The expected ServerStartOptions section was retrieved. This counts as a coverage miss.
* **cross-tenant-03.** The system abstained below the 0.55 confidence threshold. The authorized corpus supports a narrow answer on Studio organization access. This counts as a coverage miss.

The adjudications are stored on the selected run manifest under `selectedRun.interimReview`. Neither the automatic review verdicts nor a match to a labeled section is sufficient for independent quotation support.

## Resume

The worker exited after recording a free-quota pause and released its lock. OpenRouter reported 0/50 remaining. The next batch can use the same command after the allowance resets. From the original worktree with the project's Node 24 runtime:

```powershell
node --env-file-if-exists=.env.local --import tsx scripts/evaluate-reviewed-answers.ts --selected voyage-4-lite "Hybrid + rerank-3-lite"
```

The command checks free quota, acquires the versioned worker lock, verifies source compatibility and skips completed selected rows. The remaining 56 cases require an estimated 56–112 free calls before retries, spanning two to three 50-request windows. After all 100 are checkpointed, complete independent adjudication of remaining answers, calculate final metrics including multilingual accuracy and report latency with cache and pacing treatment explicit. Current case order overrepresents exact questions and refusals.

## December 7 checkpoint

The same selector resumed with 44 completed questions and 50 free requests available. It saved 25 new rows, ending at `semantic-25` at 12:55:58 UTC. Atlas contains 69 distinct selected question IDs, including all 44 previous IDs. Of the 25 new cases, 24 produced answers and `semantic-16` abstained. Across all 69 checkpoints, 48 delivered answers and all 93 returned citations passed the authorization check. Independent grading of the complete cohort remains pending.

The worker made 49 free requests at $0, exited successfully at its two-request reservation boundary, and released the run lock. The 31 remaining questions are 20 paraphrases, 10 multilingual questions and one adversarial question. Resume with the same command after the next daily reset. The baseline still has 1,200 retrieval measurements and 94 historical answer checkpoints.

## December 8 checkpoint

The daily counter showed 49 of 50 free requests available at resume. The same selector advanced from 69 to 94 distinct checkpoints. A digest of the original 69 selected rows matched before and after execution. The 1,200 baseline retrieval scores, 12 retrieval reports and 94 historical answers were also reconfirmed.

Of the 25 new cases, 23 returned cited answers. The two abstentions were `paraphrase-02` and `paraphrase-18`. The worker made 48 free requests at $0 and exited successfully with the lock released. Its one remaining budgeted request was below the two-request reservation for another case. Across the selected cohort, 71 answers were delivered and all 132 returned citations passed the authorization check. Independent quality grading remains pending.

Six questions remain after `multilingual-05`: `multilingual-06` through `multilingual-10` and `cross-tenant-09`. Resume the same selector after the next verified free-quota reset.

## Independent grading of cases 45–100 (frozen `reviewed-claims-v4.1`)

Preserves the existing `selectedRun.interimReview` decisions for cases 1–44. Each remaining case is judged strictly against its verbatim quoted passages (`providerOutputs`) and [MILESTONE-6-SOURCE-REVIEW.md](MILESTONE-6-SOURCE-REVIEW.md), without modifying Atlas checkpoints or frozen `v4.1` data.

### Batch 1 (cases 45–58: `exact-25`, `semantic-01` through `semantic-13`)

| Question ID | Decision | Citation refs (supported / total) | Language | Verbatim-quote notes |
|---|---|---|---|---|
| `exact-25` | Pass | 1/1 | English | Quote supports project name propagation into server and widget package names. |
| `semantic-01` | Fail (`[1, 7]`) | 5/7 supported (`[2, 3, 4, 5, 9]`) | English | Claim 1 asserts `"beneficial for enterprise development"` and Claim 10 asserts `"validates the dependency graph at startup"`; both clauses appear in adjacent passage sentences omitted from quotes `[1]` and `[7]`. |
| `semantic-02` | Pass | 2/2 | English | Quotes `[1, 2]` support middleware before/after tracing and timing. |
| `semantic-03` | Pass | 2/2 | English | Quotes `[1, 2]` support interceptors reshaping, masking, and caching results. |
| `semantic-04` | Pass | 2/2 | English | Quotes `[1, 2]` support pipes transforming and validating input before handler. |
| `semantic-05` | Pass | 2/2 | English | Quotes `[1, 2]` support exception filters turning thrown errors into consistent responses. |
| `semantic-06` | Pass | 2/2 | English | Quotes `[1, 2]` support guards and built-in API key, JWT, and OAuth 2.1 auth. |
| `semantic-07` | Pass | 1/1 | English | Quote `[1]` supports `Connect Your Coding Agent` covering Cursor and Copilot. |
| `semantic-08` | Pass | 2/2 | English | Quotes `[1, 2]` support `npx @nitrostack/cli init` without global install. |
| `semantic-09` | Pass | 1/1 | English | Quote `[1]` supports `npm start` serving HTTP at `localhost:3000/mcp`. |
| `semantic-10` | Pass | 1/1 | English | Three quotes from `[1]` (`Call your first tool`) support curl, NitroStudio, and Cursor steps. |
| `semantic-11` | Pass | 2/2 | English | Quotes `[1, 2]` support `CalculatorTools`, `@Tool` via `ToolDecorator`, and `npm start` reload. |
| `semantic-12` | Pass | 1/1 | English | Quote `[1]` supports capability discovery (`tools`, `resources`, `prompts`). |
| `semantic-13` | Needs human review (`[1]`) | 2/3 clear (`[2, 4]`), 1 review (`[1]`) | English | Claim 1 asserts Guards run `"before the tool's handler logic"`, but quote `[1]` only states `"Guards decide whether the call may run at all"` without the pipeline-order lead-in; Claims 2–4 are supported by `[1, 2, 4]`. |

**Batch 1 totals:** `14/14` corpus-answerable delivered, `12/14` clearly grounded, `1` failed (`semantic-01`), `1` needs human review (`semantic-13`), `26/29` citation refs clearly supported (`2` unsupported, `1` needs review), `29/29` authorized, `14/14` English.

### Batch 2 (cases 59–72: `semantic-15` through `semantic-25`, `paraphrase-01` through `paraphrase-03`)

| Question ID | Decision | Citation refs (supported / total) | Language | Verbatim-quote notes |
|---|---|---|---|---|
| `semantic-15` | Pass | 2/2 | English | Quotes `[1, 2]` support `@Widget` rendering interactive React UI. |
| `semantic-16` | Coverage miss (abstained) | 0/0 | — | Model drafted 2 valid claims (`Bootstrap / Prerequisites`), rejected by `sourceQuote` due to `\n` vs `\n\n` before `tsconfig.json` JSON block. |
| `semantic-17` | Pass | 2/2 | English | Quotes `[1, 2]` (including full `ServerStartOptions` table) support `server.start()` overrides. |
| `semantic-18` | Pass | 1/1 | English | Quote `[1]` supports `@McpApp` configuring root module, transport modes, and metadata. |
| `semantic-19` | Pass | 1/1 | English | Two quotes from `[2]` support singleton providers and passing request state via arguments/`ExecutionContext`. |
| `semantic-20` | Pass | 2/2 | English | Quotes `[1, 3]` support `@Injectable()`, module provider registration, constructor injection, and singleton sharing. |
| `semantic-21` | Pass | 1/1 | English | Quote `[1]` (`Cloud Overview / ... / Auto-scaling`) supports scaling automatically with traffic. |
| `semantic-22` | Pass | 1/1 | English | Quote `[1]` supports setting secrets in the dashboard instead of source code. |
| `semantic-23` | Pass | 3/3 | English | Quotes `[1, 2, 3]` support organization boundary, apps, MCP/chat, and NitroStudio API key sign-in. |
| `semantic-24` | Pass | 1/1 | English | Quote `[1]` supports plain JSON responses when `text/event-stream` is not accepted. |
| `semantic-25` | Pass | 2/2 | English | Quotes `[1, 2]` support per-session visibility via `ExecutionContext` and `BM25`/regex search transform. |
| `paraphrase-01` | Needs human review (`[6]`) | 1/2 clear (`[1]`), 1 review (`[6]`) | English | `[1]` (`Overview`) supports building production-ready MCP servers; `[6]` (`Quickstart / Next steps`) quotes only a sidebar link teaser echoing `"Build end-to-end, production-ready MCP servers."` without naming NitroStack. |
| `paraphrase-02` | Coverage miss (abstained) | 0/0 | — | Model drafted 3 valid claims (`Overview / Why NitroStack?`), dropped by `orgScope` filter because quotes used `"large teams"` rather than `"organization"`. |
| `paraphrase-03` | Pass | 2/2 | English | Quotes `[1, 2]` support middleware running before and after every call. |

**Batch 2 totals:** `12/14` corpus-answerable delivered (`2` coverage misses: `semantic-16`, `paraphrase-02`), `11/12` clearly grounded, `0` clear grounding failures, `1` needs human review (`paraphrase-01`), `19/20` citation refs clearly supported (`1` needs review), `20/20` authorized, `12/12` English.

### Batch 3 (cases 73–86: `paraphrase-04` through `paraphrase-17`)

| Question ID | Decision | Citation refs (supported / total) | Language | Verbatim-quote notes |
|---|---|---|---|---|
| `paraphrase-04` | Pass | 2/2 | English | Quotes `[1, 2]` support interceptors reshaping handler results. |
| `paraphrase-05` | Pass | 3/3 | English | Quote `[1]` supports Zod `inputSchema` validation; `[2, 3]` support pipes validating input. |
| `paraphrase-06` | Pass | 1/1 | English | Quote `[1]` (`Overview / Ecosystem features / Guards and authentication`) supports built-in API key, JWT, and OAuth 2.1 guards. |
| `paraphrase-07` | Pass | 1/1 | English | Quote `[1]` (`Quickstart`) supports empty folder to first tool call in about five minutes. |
| `paraphrase-08` | Pass | 1/1 | English | Two quotes from `[1]` support Starter calculator template and CLI copy/install behavior. |
| `paraphrase-09` | Pass | 1/1 | English | Quote `[1]` supports `"expression": "15 + 3 = 18"`. |
| `paraphrase-10` | Fail (`[2]`) | 1/2 supported (`[1]`) | English | Claim 4 adds `"recursively"` (`"registers every imported module recursively"`), which is absent from quote `[2]` (`"registers every imported module"`). `[1]` is supported. |
| `paraphrase-11` | Pass | 1/1 | English | Two quotes from `[1]` distinguish STDIO for local clients and HTTP `/mcp` for remote/web clients. |
| `paraphrase-12` | Needs human review (`[1]`) | 0/1 clear, 1 review (`[1]`) | English | Claim 1 asserts development mode `"watches for file changes and recompiles the server"`, but quote `[1]` (`"compiles your code, watches for changes"`) omitted the adjacent sentence `"Saving a file recompiles the server"`; Claim 2 (`localhost:3001`) is supported. |
| `paraphrase-13` | Pass | 3/3 | English | Quotes `[1, 2, 4]` support `src/index.ts` constructing the app and calling `start()`. |
| `paraphrase-14` | Pass | 2/2 | English | Quotes `[1, 2]` (`ServerStartOptions` table and `server.start()` example) support `host` and `port` options. |
| `paraphrase-15` | Fail (`[1]`) | 0/1 supported | English | Claim 2 asserts storing per-request data in fields `"would cause data from one request to be visible to or overwritten by another request"`, which is not stated in quote `[1]` (`"should not keep per-request data in its fields"`). |
| `paraphrase-16` | Pass | 1/1 | English | Two quotes from `[1]` support `@Injectable()` from `@nitrostack/core` and module provider registration. |
| `paraphrase-17` | Pass | 2/2 | English | Quotes `[1, 2]` support NitroCloud building and running the server after connecting code. |

**Batch 3 totals:** `14/14` corpus-answerable delivered, `11/14` clearly grounded, `2` failed (`paraphrase-10`, `paraphrase-15`), `1` needs human review (`paraphrase-12`), `19/22` citation refs clearly supported (`2` unsupported, `1` needs review), `22/22` authorized, `14/14` English.
