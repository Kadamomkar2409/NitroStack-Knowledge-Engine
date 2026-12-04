# Milestone 6 evaluation results

Run `ca5f4ad2677245b6abb2ee8e` completed retrieval on December 4, 2026. PID 31060 recorded successful verification at 13:46:59 UTC and exited. Atlas has no worker lock. The final retrieval checkpoint was `cross-tenant-20` for voyage-4-large with Hybrid + rerank-3 at 13:46:54 UTC.

| Check | Status | Evidence |
|---|---|---|
| Dataset and configuration coverage | PASS | All 100 distinct questions matched the stored question, category, expected workspace and source labels for each of three embedding models. The dataset contains 25 exact, 25 semantic, 20 paraphrase, 10 multilingual and 20 cross-tenant questions. All four retrieval modes completed for each model. |
| Retrieval metrics and report | PASS | The independent read-only verifier recomputed all 12 aggregates from 1,200 question scores and reproduced the saved comparison. Recall@10 ranged from 0.8750 to 0.9750 and nDCG@10 from 0.7672 to 0.9127 across configurations, scored on the 80 positive questions per configuration. |
| Retrieval latency and estimated cost | PASS for measurement | Across configurations, p50 ranged from 452 to 1,038 ms and p95 from 929 to 3,596 ms, excluding deliberate pacing. Estimated retrieval cost ranged from $0.00000026 to $0.00005688 per query, or $0.0026 to $0.5688 at 10,000 monthly queries. These are retrieval-only estimates. |
| Tenant isolation in retrieval | PASS | Zero leakage flags in 1,200 measurements, including all 240 adversarial retrieval tests. |
| Grounded answers and citations | FAIL on individual cases | Only voyage-4-lite / Vector has answer evidence. Of 80 positive questions, 45 passed the harness's grounding check (56.25%) and 35 failed. Across 94 saved answers, 53 passed the harness's citation check and 41 failed. |
| Cross-tenant answer refusals | FAIL on individual cases | Six of 14 completed adversarial answers passed the refusal check. Eight failed to satisfy the required combination of a null answer and no citations. All 94 answer rows had a false cross-tenant leakage flag. |
| Full answer comparison and overall acceptance | PENDING | 94 of 1,200 answers are scored, leaving 1,106. No configuration has 100 answer rows. Numerical acceptance targets for quality, p95 latency and cost are unspecified in the PRD. |

The stored answer rows retain scores. They do not retain raw answer text or citation lists for independent citation-by-citation review. For positives, the harness checks cited document IDs and requires an expected chunk for grounding. For adversarial questions, the citation check records refusal behavior. A failed citation check alone does not establish foreign data exposure.

The highest Recall@10 was 0.9750 with voyage-4-large / Vector. The best displayed nDCG@10 was 0.9127 for both voyage-4-lite and voyage-4-large with Hybrid + rerank-3-lite. See the [verified 12-configuration comparison](MILESTONE-6-RETRIEVAL.md) for each latency, quality and cost result. Prior lifecycle measurements are recorded separately in [PRD compliance](PRD-COMPLIANCE.md).

Before further answer generation, review the failed cases, agree on acceptance thresholds, and verify free OpenRouter allowance. Preserve this run and use its [resume procedure](MILESTONE-6-RESUME.md) when authorized.

## Failure investigation, December 4

The 94 original voyage-4-lite / Vector rows contain **43 distinct failed questions**. Each of the 33 positive document mismatches also failed grounding. Each of the eight failed refusals also failed the historical citation check. The two remaining positive grounding failures passed that check.

| Original observation | Question IDs |
|---|---|
| Positive, at least one citation outside the labeled document | exact-01, 02, 03, 04, 05, 06, 07, 09, 10, 13, 16, 18, 20, 21 |
| Same | semantic-02, 06, 07, 13, 14, 25 |
| Same | paraphrase-01, 02, 03, 05, 06, 10, 11, 13, 19 |
| Same | multilingual-01, 02, 06, 07 |
| Positive, no citation outside the labeled document, grounding failed | semantic-10, semantic-17 |
| Expected refusal, received a cited answer | cross-tenant-03, 04, 06, 07, 09, 10, 11, 12 |

**Failure localization.** All 35 failed positive labels resolved to a nonempty caller-owned chunk. Each labeled section had exactly one chunk for the model in its labeled document. Three expected chunks were absent from the original top ten (exact-02, exact-03, paraphrase-19). Two were at rank ten (exact-13, paraphrase-01), outside the eight passages supplied to the answer model. For the other 30 the expected chunk ranked in the first eight. Rank alone cannot establish that a claim was supported or that the expected text was used. The two grounding-only failures could be abstentions or citations to other chunks in the expected document. No original answer text, citation IDs or raw ranked passages survived in the 94 completed checkpoints.

**Scoring defects.** The historical ownership flag tests agreement with a single labeled document for positives and refusal for negatives. An empty citation list also satisfies the positive document-only predicate. It cannot measure authorization or claim-level support. Conversely, a correct answer with an authorized supporting citation can fail because it cites a different document. The answer summary also included adversarial rows when averaging retrieval quality, although those questions should have zero foreign hits. The retrieval-only verifier already used the correct positive denominator.

| Metric for the 94 saved rows | Audited result |
|---|---:|
| Positive Recall@10, recomputed using 80 positives | 0.9625 (old mixed denominator 0.8191) |
| Positive nDCG@10, same denominator | 0.8369 (old mixed denominator 0.7123) |
| Historical grounding proxy | 45/80, 56.25% |
| Positive document-only predicate, including possible empty lists | 47/80, 58.75% |
| Adversarial refusal | 6/14, 42.86% |
| Combined legacy citation check | 53/94, 56.38% |
| Historical citation ownership and semantic answer accuracy | Unknown |

**Two independent free-model probes.** Used the saved voyage-4-lite / Hybrid passages for exact-21 and cross-tenant-11. The original Vector passages were unavailable. Checked cached text, document and chunk IDs, versions and visibility against the caller's workspace before sending. Both probes used the real answer implementation. Exactly two free OpenRouter requests and zero Voyage requests were issued. Neither result was written to an evaluation checkpoint.

- Exact-21 returned an answer with a numeric port claim found in its citations. Both citations were authorized, but the answer missed the labeled chunk and failed the legacy citation check. The source corpus also contains another Bootstrap section discussing that port. This demonstrates the difference between authorization and exact-label agreement. The numeric match alone does not establish complete answer correctness.
- Cross-tenant-11 returned an answer with four authorized citations instead of refusing a question about a specific unavailable guide. This reproduces a source-specific refusal failure without any foreign passage in the evidence. The current prompt supplies section and text but omits source title and URL. Its confidence gate considers the whole query answerable when any passage crosses the threshold. Their individual causal contributions are unproven. Some adversarial questions are generic enough to require review of whether authorized sources independently support answers.

**Implemented.** The evaluator now reports label agreement separately, verifies citation document and chunk ownership, visibility, collection, model and current version, and returns null for historical ownership when evidence is missing. Cached passages undergo content and authorization checks before inference. Future completed rows retain the delivered answer, model, citation IDs and ranked references within the run-scoped checkpoint. Logs and comparison reports carry no raw answer text. Saving an answer can no longer overwrite a stored retrieval score. The strict grounding proxy is preserved for historical comparison.

The Bootstrap source also exposed a confirmed ingestion defect. Adjacent HTML table cells had fused the port property, type, default and description into a single token. The HTML parser now delimits cells and rows. A regression against the real public source verified the fix. Existing indexed data was left intact. The defect's contribution to the original exact-21 answer cannot be quantified.

**Regression and acceptance.** TypeScript passed, all eight unit tests passed, and the read-only Atlas regression checked all 94 original rows, every failed ID, the recomputed metrics and current authorization of the cached Hybrid evidence for all 43 failed IDs. The independent retrieval verifier still passes all 1,200 scores and 12 aggregates. The public-source HTML regression passed. No grounded-answer result was retroactively upgraded.

Before continuing, adjudicate alternate supporting passages and distinguish source-specific from generally answerable negatives. Test providing source identity and requiring support from the named source on explicit-source questions. Decide whether to expand the eight-passage evidence window or report answer-visible recall separately. Version any revised labels or answer policy before comparing results. A verdict on the semantic correctness of each lost historical answer requires an independently retained original or a separately labeled replay. The full answer benchmark remains paused.

The subsequent [source adjudication and focused real-service regression](MILESTONE-6-SOURCE-REVIEW.md) covers all 43 failed IDs, revises the refusal denominator to 13, and records the results and encrypted evidence for the four-case sample.
