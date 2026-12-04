import type { Identity } from '../backend/core/db.ts';
import { chunks, documents, tenantFilter } from '../backend/core/ingest.ts';

type EvidenceRef = { chunkId: string; documentId: string; text: string; sectionPath: string };

export async function verifyEvaluationEvidence(identity: Identity, collection: string, model: string, refs: EvidenceRef[]) {
  if (!refs.length) return;
  const scope = { ...tenantFilter(identity), collectionId: collection, embeddingModel: model };
  const docs = await documents().find({ ...scope, _id: { $in: refs.map(r => r.documentId) } },
    { projection: { version: 1 } }).toArray();
  const active = new Map(docs.map(d => [d._id, d.version]));
  const passages = await chunks().find({ ...scope, _id: { $in: refs.map(r => r.chunkId) } },
    { projection: { version: 1, documentId: 1, text: 1, sectionPath: 1 } }).toArray();
  const byId = new Map(passages.map(p => [p._id, p]));
  for (const ref of refs) {
    const p = byId.get(ref.chunkId);
    if (!p || p.documentId !== ref.documentId || active.get(p.documentId) !== p.version ||
        p.text !== ref.text || p.sectionPath !== ref.sectionPath) {
      throw new Error('Evidence failed current workspace authorization or version checks.');
    }
  }
}
