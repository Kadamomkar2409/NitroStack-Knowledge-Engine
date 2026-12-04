import type { Identity } from '../backend/core/db.ts';
import { chunks, documents, tenantFilter } from '../backend/core/ingest.ts';

type EvidenceRef = { chunkId: string; documentId: string; text: string; sectionPath: string; source: { title: string; url?: string; path?: string } };

export async function verifyEvaluationEvidence(identity: Identity, collection: string, model: string, refs: EvidenceRef[]) {
  if (!refs.length) return;
  const scope = { ...tenantFilter(identity), collectionId: collection, embeddingModel: model };
  const docs = await documents().find({ ...scope, _id: { $in: refs.map(r => r.documentId) } },
    { projection: { version: 1, source: 1 } }).toArray();
  const active = new Map(docs.map(d => [d._id, d]));
  const passages = await chunks().find({ ...scope, _id: { $in: refs.map(r => r.chunkId) } },
    { projection: { version: 1, documentId: 1, text: 1, sectionPath: 1 } }).toArray();
  const byId = new Map(passages.map(p => [p._id, p]));
  for (const ref of refs) {
    const p = byId.get(ref.chunkId);
    const doc = active.get(ref.documentId);
    if (!p || !doc || p.documentId !== ref.documentId || doc.version !== p.version || doc.source.title !== ref.source.title ||
        doc.source.url !== ref.source.url || doc.source.path !== ref.source.path ||
        p.text !== ref.text || p.sectionPath !== ref.sectionPath) {
      throw new Error('Evidence failed current workspace authorization or version checks.');
    }
  }
}
