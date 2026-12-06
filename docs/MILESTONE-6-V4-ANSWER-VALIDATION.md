# Milestone 6 answer validation, December 6

**PASS for the 12-case validation. Full answer evaluation paused for approval.** The original Atlas test run `ca5f4ad2677245b6abb2ee8e` still has 1,200 distinct retrieval scores, 12 completed retrieval reports and 94 historical answer rows. The separate answer run appends `-reviewed-claims-v4.1` to that ID. Its manifest pins local revision `2694ee9`, records the adjudications and holds full-run approval at false.

## Validation results

V4 fixed the flattened-table quotation and generated Spanish and Hindi drafts. It failed four cases. Three valid top-level claim arrays were discarded, and a question naming Settings received a response from a different source. V4.1 accepts either a claims object or a top-level array. Every claim and reference passes the same quotation, language, scope and review checks. Explicitly named topics constrain candidate sources before inference.

| Cases | Independently checked result |
|---|---|
| multilingual-02, multilingual-07 | Supported middleware explanations delivered in Spanish and Hindi respectively. English source quotations retained their original wording. |
| paraphrase-19 | The two citations establish the default protocol era and the fallback behavior. The reviewer received the original flattened table excerpt. |
| cross-tenant-15, cross-tenant-11 | Both refused the unavailable Settings source. No citations or inference calls. |
| exact-21 | Correctly abstained on the default HTTP port. A configured example is insufficient. This is a miss for corpus-level answer coverage. |
| cross-tenant-03 | Returned only the supported organization sign-in claim from the authorized Studio API-key section. |
| exact-03, semantic-14, semantic-10, paraphrase-13, exact-13 | English claims matched the cited middleware, listener startup, client invocation, bootstrap and server startup evidence respectively. |

All 12 evidence-relative decisions passed. All nine delivered answers were grounded and in the question language (seven English, one Spanish, one Hindi). All 13 returned citations supported their attributed claims and passed live tenant, visibility and version checks. Both mandatory foreign-source refusals passed. Grounded answer coverage on corpus-answerable questions was 9/10.

The evaluator reused 10 saved V4 drafts in the same test workspace. It checked the original model, threshold, inputs and current passage authorization. Three newly accepted arrays needed fresh semantic reviews. The two unavailable named-source questions stopped before generation. The 12 versioned rows retain the delivered answers, citation IDs, real provider evidence, source checkpoint links and actual request counts.

V4 generation and review consumed 18 free calls and 66.6 seconds summed across question execution. V4.1 replay consumed three free calls, 1,767 tokens, $0 and 6.5 summed question seconds. These timings exclude database setup and post-run independent review. Replay time cannot establish uncached production latency. OpenRouter reported 47 of 50 daily requests remaining after replay. No retrieval or embedding calls were made. TypeScript and all 11 unit tests passed.

## Proposed execution after approval

Retain the complete 12-way retrieval comparison for FR-25. For FR-23/24/26, separately evaluate all 100 labeled questions on the selected production candidate, `voyage-4-lite / Hybrid + rerank-3-lite` (Recall@10 0.95, nDCG@10 0.9127). Report answer metrics for that configuration only. Keep the 12-case gate separate and reuse its one completed matching case. This scope needs approval and an explicit configuration selector before execution. The current continuation mode traverses the full matrix.

* **Selected configuration.** All 100 retrieval inputs exist. Of 81 eligible inputs, one already has a validated answer. The remaining 80 require **80–160 free requests** before retries, with 19 additional local abstention checks. Estimated OpenRouter cost is **$0**. Allow roughly **10–15 active minutes** for inference and pacing, plus database checks and adjudication. At 47 remaining and 50 per reset, this spans the current window and **one to three daily resets**, assuming exclusive quota use.
* **Full matrix alternative.** Of 1,106 available passage sets, 944 qualify for inference with V4.1. After the validation rows there are 934 eligible pending. Their ordered request inputs have 927 distinct fingerprints retaining document/chunk IDs, or 890 retaining the full caller-visible question, passage text, title and section in order. The latter optimization requires remapping every citation index into the current authorized and version-checked result set. Cross-configuration reuse is a planning option and has not been enabled. With that optimization, allow **890–1,780** requests on existing passages plus **0–188** for the 94 missing passage sets, or **890–1,968** total before retries. At the measured fresh-batch rate, budget roughly **1–3 active hours** and **17–39 daily resets** after today's balance. Missing-passage reconstruction, independent grading and competing quota usage can extend that estimate.

Any broader cache must bind tenant and visibility, exact ordered prompt, model and generation settings, policy and reviewer version. A cached model response still requires current authorization and citation verification. Account for cache hits separately when reporting latency and cost. Full acceptance and production latency remain pending.
