export interface EvalRow {
  _id: string;
  timestamp: string;
  config: {
    label?: string; mode?: string; embeddingModel?: string; rerank?: boolean;
    rerankModel?: string; smoke?: boolean; phase?: string;
  };
  metrics: {
    queries?: number; questions?: number; recallAt10?: number; ndcgAt10?: number;
    groundedAnswerAccuracy?: number; p50Ms?: number; p95Ms?: number; costPerQuery?: number | null;
  };
}

export function EvaluationTable({ runs }: { runs: EvalRow[] }) {
  return <div className="tableWrap"><table>
    <thead><tr>{['Configuration', 'Embedding model', 'Run date', 'Queries', 'Recall@10', 'nDCG@10',
      'Grounded accuracy', 'p50 (ms)', 'p95 (ms)', 'USD/query'].map(title => <th key={title}>{title}</th>)}</tr></thead>
    <tbody>{runs.map(({ _id, timestamp, config, metrics }) => {
      const label = config.label || [config.mode, config.rerank && config.rerankModel].filter(Boolean).join(' + ');
      return <tr key={_id}>
        <td><strong>{label || 'Retrieval run'}</strong>{config.smoke && <small>Smoke test</small>}
          {config.phase === 'retrieval' && <small>Retrieval only</small>}</td>
        <td>{config.embeddingModel ?? '—'}</td><td>{new Date(timestamp).toLocaleString()}</td>
        <td>{metrics.queries ?? metrics.questions ?? '—'}</td>
        {[metrics.recallAt10, metrics.ndcgAt10, metrics.groundedAnswerAccuracy, metrics.p50Ms, metrics.p95Ms]
          .map((value, i) => <td key={i}>{value?.toLocaleString(undefined, { maximumFractionDigits: 3 }) ?? '—'}</td>)}
        <td>{metrics.costPerQuery?.toFixed(8) ?? '—'}</td>
      </tr>;
    })}</tbody>
  </table></div>;
}
