/// <reference lib="webworker" />
import { applyFormFill, discoverFormFields } from '../../packages/kaidocs-engine/src';
import type { FormFillPlan } from '../../packages/kaidocs-engine/src';
export type FormWorkerRequest = { kind: 'discover'; bytes: Uint8Array } | { kind: 'fill'; bytes: Uint8Array; plan: FormFillPlan };
self.onmessage = async (event: MessageEvent<FormWorkerRequest>) => {
  try {
    const request = event.data;
    if (request.kind === 'discover') {
      self.postMessage({ ok: true, result: await discoverFormFields(request.bytes) });
    } else {
      const result = await applyFormFill(request.bytes, request.plan);
      (self as unknown as Worker).postMessage({ ok: true, result }, [result.bytes.buffer as ArrayBuffer]);
    }
  } catch {
    // Do not expose parser exception details, field values, or PDF contents to logs/UI.
    self.postMessage({ ok: false, message: 'This PDF could not be safely processed. Check the form fields and try again. Your original is unchanged.' });
  }
};
