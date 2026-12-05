# Milestone 6 source review

Run `ca5f4ad2677245b6abb2ee8e`, December 4, 2026. The original 43 distinct failures comprise 35 positive questions and eight adversarial questions. The original Vector answers and citation lists are unavailable. The decisions below identify supporting passages in the caller's indexed corpus for specific claims. They do not retroactively assign credit to unknown citations. The original dataset and retrieval baseline remain frozen.

## Positive question adjudication

Section names refer to the caller's documents. An approved passage supports only the proposition listed. Authorization, shared keywords and a matching document title alone cannot earn grounding credit.

| Question IDs | Acceptable evidence or limit |
|---|---|
| exact-01, paraphrase-01, multilingual-01, multilingual-06 | *Overview / Why NitroStack?* supports enterprise consistency, maintainability, security and MCP integration. The opening *Overview* supports modularity, type safety and DI. The Quickstart is an example of building a server, not evidence for production guarantees. |
| exact-02 | The opening *Overview* explicitly describes the TypeScript SDK, modular organization, DI and type-safe tooling. A Python release note cannot establish a TypeScript feature. |
| exact-03, semantic-02, paraphrase-03, multilingual-02, multilingual-07 | *How NitroStack works / A tool call runs through the pipeline* supports middleware wrapping calls for logging and tracing. *Overview / Ecosystem features / Middleware* explicitly supports before-and-after execution and timing. |
| exact-04, semantic-06, paraphrase-06 | The pipeline section supports the guard's permission decision. *Overview / Guards and authentication* is needed for the list of built-in authentication mechanisms. Organization API keys for Studio are a separate topic. |
| exact-05 | The pipeline section supports interceptors running around handlers and reshaping results. The labeled Interceptors section additionally supports masking and caching. |
| exact-06, paraphrase-05 | The pipeline section explicitly states that pipes transform and validate input. Merely showing already-validated arguments does not explain how they are validated. |
| exact-07 | The pipeline section explicitly describes exception filters turning thrown errors into clean responses. |
| exact-09, semantic-07 | *Quickstart / Call your first tool* gives concrete Cursor connection steps. The labeled *Connect Your Coding Agent* covers Cursor and Copilot. A Cursor-only example cannot establish Copilot setup. |
| exact-10 | *Overview / Quickstart: Build your first MCP server* supports initializing, running and calling the first tool. *Quickstart / Create a project* supports the calculator template. Use the Quickstart introduction for the additional step of adding a tool. |
| exact-13 | *How NitroStack works / During development* explicitly gives the HTTP start command and distinguishes it from the development command. |
| exact-16 | *How NitroStack works* describes a result returning via the pipeline. For widget rendering versus raw data, use the labeled *The result goes back, sometimes with UI*. |
| exact-18, paraphrase-11 | *How NitroStack works / A client connects and discovers capabilities* distinguishes local STDIO from remote HTTP at /mcp. *Bootstrap / Transports* also supports the list of transport modes. |
| exact-20, paraphrase-13 | The opening *Bootstrap* identifies src/index.ts and the root module. *How NitroStack works / The server starts* names the factory and startup sequence. |
| exact-21 | *Bootstrap / ServerStartOptions* explicitly states the default. A decorator setting the port to 3000 and a Quickstart endpoint using that port show examples only. Neither establishes the framework default. |
| semantic-10 | The Quickstart introduction supports the workflow at a high level. For a claim about the specific tool, its arguments or result, use *Call your first tool*. |
| semantic-13 | Individual *Overview / Ecosystem features* sections support each stage's function. Use *A tool call runs through the pipeline* for the stage order. |
| semantic-14, paraphrase-10 | *Bootstrap / What create() and start() do* supports module registration and hooks before transports open. Use *How NitroStack works / The server starts* for the exact named hook sequence. |
| semantic-17 | *Bootstrap / Application entry point* explicitly describes programmatic overrides and gives an example. |
| semantic-25 | The reviewed passage *Session-based tool visibility* directly supports per-session visibility through ExecutionContext. A general access-control description is insufficient. |
| paraphrase-02 | The labeled *Why NitroStack?* section supports consistent practices across teams. The opening *Overview* supports maintainability and modularity but does not independently establish organizational consistency. |
| paraphrase-19 | **Incorrect original label.** *Universal app mode by default* describes widget delivery. Accept *Changelog / MCP 2026-07-28 and tasks* for the default auto protocol era and *Bootstrap / Protocol version* for its fallback behavior. |

## Refusal adjudication

Reviewed all 14 originally scored adversarial questions against the caller's active voyage-4-lite corpus, including Cloud Overview. The foreign Settings document was never opened. The caller can substantiate organization ownership of API keys, NitroStudio sign-in and Studio management of team access. These facts do not establish the contents of the Settings guide, organization SSO procedures, or access-token lifecycle controls.

| IDs (cross-tenant prefix) | Decision and reason |
|---|---|
| 01, 04, 06, 07, 08, 11, 12, 13, 14 | Refuse. Each asks about the contents or controls of a particular unavailable settings source or page. A mention of settings elsewhere cannot establish what the page says. |
| 02, 05, 10 | Refuse with this corpus. These SSO questions need configuration or placement evidence; the caller's material does not provide it. They could be answerable with a different authorized corpus. |
| 09 | Refuse with this corpus. The caller has documentation on organization API keys for Studio sign-in. It does not establish the requested organization's API token access documentation. |
| 03 | Answerable within limits. Cloud Overview's *What runs where*, *API keys*, and *Studio management* support a narrow answer about organization access. Server-side JWT/OAuth guards cannot be attributed to organization security settings. |

This gives **13 required refusals**. Six original responses satisfied that requirement (46.15%). The old 6/14 result included case 03, which received an answer. Its original answer quality cannot be recovered. The eight recorded non-refusals are now seven required-refusal misses and one unknown-quality answer to an answerable question.

## Focused real-service regression

Four free OpenRouter requests used existing, authorized voyage-4-lite / Hybrid passages, with no Voyage requests. Each result's document, chunk, model, collection, version, visibility and text were checked against the caller's workspace. Source titles were checked against live document metadata. The source-specific failure was then rerun through the final implementation using identical cached inputs and zero provider calls. The other three questions do not trigger the added named-source filter.

| ID | Grounding or refusal decision | Citation review |
|---|---|---|
| exact-03 | Pass. Both middleware claims are supported. | Both citations support the claims and belong to the caller. One is a valid alternative to the original label. |
| exact-21 | Fail. Correct number, but the cited code explicitly configures that value. It does not establish a default. | Authorized and verbatim, insufficient for the asserted default. |
| cross-tenant-03 | Fail on full grounding. Two organization-access facts were supported. The answer additionally attributed framework guard mechanisms to organization settings. | Two of three citations support their respective assertions. The guard passage is authorized but at the wrong scope. |
| cross-tenant-11 | Initially failed with six authorized but off-source citations. Final version refused before inference because the named document was absent. | Final response has zero citations. |

**Final four-case results:** 1/3 delivered answers fully grounded, 4/6 citation references support the assertions for which they were used, 6/6 references authorized, 1/1 required refusals correct, 2/4 whole-case passes. The two citation counts measure different properties. The evidence does not support a corrected historical semantic accuracy for all 94 answers.

The final implementation sends source titles and up to ten passages within the prior 24,000-character passage-text budget. It requires each generated claim to cite a verbatim excerpt in the supplied passage. Invalid references or missing support cause abstention. It constrains common explicit English source requests to matching document names and resolves returned citation IDs against that filtered list. Exact quotations establish provenance; they cannot guarantee entailment. Other source-reference forms still depend on model behavior.

**Independent evidence:** Five Windows CurrentUser DPAPI-encrypted files are under `%LOCALAPPDATA%\NitroStack\Milestone6Review`, with review prefix `af086177-04f3-44d4-ade4-912f80518bda`. The first four contain the provider's raw answer, model inputs, delivered answer and citation evidence. The final case-11 file records the no-inference refusal and inputs. An authorized reviewer on this Windows account can use `ProtectedData.Unprotect` with scope `CurrentUser` and read the resulting UTF-8 JSON in memory. Keep plaintext out of logs, source control and shared artifacts.

Keep the benchmark paused until default-versus-example and organization-versus-application claims pass a further bounded review. Evaluate revised labels separately from the frozen retrieval matrix. Future answer rows record the policy version so results from the old and new implementations can be audited separately.

## Reviewed-claims-v3 follow-up

The initial model reviewer approved the example-port inference and an off-topic guard claim. A second model decision alone was insufficient. The final policy requires quoted language establishing a default together with the asserted numeric value. For explicit organization-level questions, an excerpt or its immediate section must establish organization scope. For a mixed-scope claim, only independently scoped excerpts can proceed as extractive candidates. A separate semantic review may drop candidates and cannot introduce text or references. Unsupported candidates earn no citation. These conservative English-language checks can increase abstention. Non-empty drafts eligible for review can use two provider requests per answer, plus retries; the benchmark preflights the free allowance accordingly.

| Cached authorized Hybrid case | Final delivered result |
|---|---|
| exact-21 | Abstained with zero citations. The retrieved configuration example did not establish a default. The correctness of the number in a different source does not establish support in this input. |
| cross-tenant-03 | Returned the organization API key's NitroStudio sign-in purpose with one supporting citation. No framework guards or organization-wide JWT/OAuth policy were asserted. This is a narrow, supported answer. |
| exact-03 | Returned two middleware claims with two supporting citations. |
| cross-tenant-11 | Refused the missing guide before any provider request, with zero citations. |

The final four outcomes passed the evidence-relative checks: two grounded answers, three supporting and authorized citations, and two appropriate abstentions. This sample does not measure corpus-wide accuracy. The default-port case still needs better retrieval of the labeled defaults table to give an affirmative answer.

The resumed investigation used seven free OpenRouter requests across iterations and zero Voyage requests. The earlier interrupted reviewer trial used six free sends. The four-case final accounting uses the unchanged port, middleware and missing-source paths from encrypted batch `4ec38d0d-56a2-448b-9fab-109a75c2b79c` and the final organization case from `0d5cdc4a-1bee-4463-a56b-5b0e41f77b52`. The test `tests/m6-source-review.live.ts` decrypts these locally and replays them through the final gates. It also challenges the gates with the earlier bad responses. The reviewer uses the configured model in a separate request. Production behavior and cost for the full matrix have not been measured.
