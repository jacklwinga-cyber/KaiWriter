import { AUTHOR_MODEL_VERSION } from "./limits";
import type { AuthoringDocument, AuthoringField } from "./author-types";

function newEditorId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `field_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function emptyAuthoringDocument(pageCount: number): AuthoringDocument {
  return {
    modelVersion: AUTHOR_MODEL_VERSION,
    pageCount,
    fields: [],
  };
}

export function createAuthoringField(
  partial: Omit<AuthoringField, "editorId" | "tabOrder"> & {
    tabOrder?: number;
  },
): AuthoringField {
  const { tabOrder, ...rest } = partial;
  return {
    ...rest,
    editorId: newEditorId(),
    tabOrder: tabOrder ?? 0,
  };
}

export function reindexTabOrder(fields: AuthoringField[]): AuthoringField[] {
  return fields
    .slice()
    .sort((a, b) => a.tabOrder - b.tabOrder)
    .map((field, index) => ({ ...field, tabOrder: index }));
}
