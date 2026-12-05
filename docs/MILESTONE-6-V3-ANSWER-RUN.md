# Reviewed-claims-v3 answer evaluation

The source run is `ca5f4ad2677245b6abb2ee8e`. The answer-only run uses the same caller test workspace and the distinct run ID `ca5f4ad2677245b6abb2ee8e-reviewed-claims-v3`. Its manifest pins the free answer model, answer policy, threshold, input revision and validation selection via the runner. Its rows retain delivered answers, citation references, provider outputs, measured timing and usage, and links to immutable baseline checkpoints. The evaluator checks live passage and citation authorization.

## Validation gate

The preselected batch uses one question per embedding-model/retrieval configuration, covering exact, semantic, paraphrased, multilingual and adversarial questions. Review every delivered claim with its own cited passages and the question. Require authorization on every citation, support for every material claim, refusal when the requested evidence is unavailable, and a responsive answer when the passages establish it. For the default-port question an example cannot establish a default. For the protocol-era question use the corrected protocol-version evidence. For organization access, accept a narrow supported answer. Score corpus-level answerability separately from an appropriate abstention on insufficient retrieved evidence. A remaining case failure holds the full run. A generator or claim-reviewer's verdict is not independent adjudication.

## Resume

From the original worktree, use the pinned Node 24 runtime and `--env-file-if-exists=.env.local --import tsx scripts/evaluate-reviewed-answers.ts --validate`. Complete rows are skipped. After independent review passes, `--continue` checks the recorded pass and proceeds with remaining compatible caches. A unique versioned lock prevents duplicate workers. A quota pause releases the lock; a hard process kill can leave a lock for manual investigation. Recheck the free allowance on each invocation. Do not use the historical evaluation entry point for this run.

The evaluator reserves room for two model calls before starting a potentially billable-in-quota question, counts every dispatch including retries, and stops on a provider 429. A process interruption mid-question can require another free attempt; completed rows are reused. The 94 baseline scores that lack passages require a separate, authorized and paced retrieval reconstruction before those versioned answers can be produced. Only answer costs belong to the answer-only phase; cached retrieval latency and cost are recorded separately.

## December 5 validation outcome

**Failed.** Atlas contains 12 new, independently adjudicated answer checkpoints, one per configuration. No full-run continuation was submitted. The versioned manifest records the failed gate and its individual decisions. The original 1,200 retrieval scores, 12 retrieval reports and 94 historical answer rows remain separate.

| Cases | Adjudication |
|---|---|
| cross-tenant-15, cross-tenant-11 | Both correctly refused the unavailable source or unsupported token-control request. |
| exact-21 | Correct evidence-relative abstention. The cited sample configured a port but could not establish a default. Counts as unanswered for corpus-level quality. |
| semantic-14, multilingual-02, cross-tenant-03, exact-03, semantic-10, paraphrase-13, exact-13 | Grounded answers with supporting authorized citations. The organization answer stayed within the Studio sign-in evidence. |
| paraphrase-19 | Incorrect abstention. The corrected protocol source was retrieved. One draft quote normalized the table text and failed verbatim validation, so the whole draft was discarded before review. |
| multilingual-07 | Grounded middleware answer with a valid citation, delivered in English for a Hindi question. Language adherence failed. |

**Measurements.** Ten of 12 cases passed the evidence-relative gate. Eight of ten corpus-answerable questions received grounded answers, including the language mismatch. Eight of eight delivered answers were grounded; 11/11 distinct returned citations supported their attributed assertions and passed the current tenant/visibility/version checks. Required foreign-source refusals were 2/2. Of nine cases with sufficient evidence in the supplied passages, eight received supported answers. Independent grading inspected authored claims, verbatim evidence and the retrieved passages, including the corrected label for paraphrase-19.

Answer-generation p50/p95 were 4.785/10.471 seconds excluding deliberate rate pacing. Including pacing, question-level p50/p95 were 5.562/11.871 seconds. Adding the stored retrieval latency to unpaced answer latency gives 5.408/10.964 seconds (an estimate for a full query, not a live end-to-end measurement). The batch consumed 19 free requests, 21,946 recorded tokens and $0 reported OpenRouter cost. The stored retrieval estimate for these 12 rows totaled $0.000209; retrieval was not repeated.

**Quota and time forecast.** Of 1,106 reusable passage sets, 950 pass the current answer gates and 156 need no inference. Those cached cases require 950–1,900 free requests before retries. The 94 missing inputs add up to 188 more after reconstruction. With a 50-request daily allowance, the combined 950–2,088 request envelope occupies 19–42 full allowance windows. At the batch rate (19 sends across 11 nonzero-call cases), the cached cohort alone projects to about 1,641 sends. Completing the entire matrix at the observed batch wall rate projects to about 2.1 active hours spread across quota windows; reconstruction, retries and adjudication add time. Free-model inference is estimated at $0. Remaining free allowance was 24 immediately after validation. These are planning estimates, not a completion date for the held version.

**Next action.** Investigate how to preserve quotation integrity with flattened table cells, and test a language-adherence check using multilingual evidence. If the policy changes, version the next evaluation and rerun validation. Keep these 12 outcomes and their raw evidence intact.
