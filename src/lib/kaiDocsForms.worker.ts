/// <reference lib="webworker" />
import { applyFormFill, discoverFormFields, discoverAuthoringSource, applyFormAuthor } from '../../packages/kaidocs-engine/src';
import type { FormFillPlan, AuthoringDocument } from '../../packages/kaidocs-engine/src';
export type FormWorkerRequest = { kind: 'discover'; bytes: Uint8Array } | { kind: 'fill'; bytes: Uint8Array; plan: FormFillPlan } | { kind: 'design'; bytes: Uint8Array } | { kind: 'author'; bytes: Uint8Array; document: AuthoringDocument };
self.onmessage = async (event: MessageEvent<FormWorkerRequest>) => {
  try {
    const request = event.data;
    if (request.kind === 'discover') {
      self.postMessage({ ok: true, result: await discoverFormFields(request.bytes) });
    } else if (request.kind === 'design') {
      self.postMessage({ ok: true, result: await discoverAuthoringSource(request.bytes) });
    } else {
      const result = request.kind === 'author' ? await applyFormAuthor(request.bytes, request.document) : await applyFormFill(request.bytes, request.plan);
      (self as unknown as Worker).postMessage({ ok: true, result }, [result.bytes.buffer as ArrayBuffer]);
    }
  } catch {
    // Do not expose parser exception details, field values, or PDF contents to logs/UI.
    self.postMessage({ ok: false, message: 'This PDF could not be safely processed. Check the form fields and try again. Your original is unchanged.' });
  }
};
