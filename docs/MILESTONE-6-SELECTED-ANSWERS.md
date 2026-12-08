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
