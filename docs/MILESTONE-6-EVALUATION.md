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
