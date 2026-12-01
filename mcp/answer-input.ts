import { z } from 'zod';

// MCP clients commonly submit an empty optional text field. Treat it as unset;
// the answer pipeline still validates non-empty model IDs against its allowlist.
export const answerModelSchema = z.string().trim().max(200).optional();

export function normalizeAnswerModel(model?: string) {
  return model?.trim() || undefined;
}
