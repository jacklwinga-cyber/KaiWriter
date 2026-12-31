/**
 * Prove that rediscovered fields match the authoring plan for every accepted property.
 * Custom appearance streams are intentionally regenerated as Helvetica/WinAnsi —
 * this checker validates field semantics, not byte-identical AP streams.
 */

import type { AuthoringDocument, AuthoringField } from "./author-types";
import type { FormDiscoverResult, SafeFormFieldDescriptor } from "./types";

const GEOM_TOLERANCE = 0.000001;

function valuesEqual(
  a: string | string[] | boolean | null | undefined,
  b: string | string[] | boolean | null | undefined,
): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    const left = Array.isArray(a) ? [...a].sort() : [];
    const right = Array.isArray(b) ? [...b].sort() : [];
    return left.length === right.length && left.every((value, i) => value === right[i]);
  }
  if (a == null && (b == null || b === "" || b === false)) return true;
  if (b == null && (a == null || a === "" || a === false)) return true;
  return a === b;
}

function optionsEqual(a: string[] | undefined, b: string[] | undefined): boolean {
  const left = a ?? [];
  const right = b ?? [];
  return left.length === right.length && left.every((value, i) => value === right[i]);
}

function widgetGeometryClose(
  planned: { pageIndex: number; x: number; y: number; width: number; height: number },
  found: { pageIndex: number; x: number; y: number; width: number; height: number },
): boolean {
  return (
    planned.pageIndex === found.pageIndex &&
    Math.abs(planned.x - found.x) < GEOM_TOLERANCE &&
    Math.abs(planned.y - found.y) < GEOM_TOLERANCE &&
    Math.abs(planned.width - found.width) < GEOM_TOLERANCE &&
    Math.abs(planned.height - found.height) < GEOM_TOLERANCE
  );
}

function fieldMatchesPlan(
  planned: AuthoringField,
  found: SafeFormFieldDescriptor,
): string | null {
  if (found.name !== planned.name) return `name mismatch for ${planned.name}`;
  if (found.type !== planned.type) return `type mismatch for ${planned.name}`;
  if (found.required !== planned.required) return `required mismatch for ${planned.name}`;
  if (found.readOnly !== planned.readOnly) return `readOnly mismatch for ${planned.name}`;
  if ((found.multiline ?? false) !== (planned.multiline ?? false)) {
    return `multiline mismatch for ${planned.name}`;
  }
  if ((found.comb ?? false) !== (planned.comb ?? false)) {
    return `comb mismatch for ${planned.name}`;
  }
  if ((found.maxLength ?? null) !== (planned.maxLength ?? null)) {
    return `maxLength mismatch for ${planned.name}`;
  }
  if ((found.alignment ?? "left") !== (planned.alignment ?? "left")) {
    return `alignment mismatch for ${planned.name}`;
  }
  if ((found.multiSelect ?? false) !== (planned.multiSelect ?? false)) {
    return `multiSelect mismatch for ${planned.name}`;
  }
  if (planned.type !== "radio" && planned.type !== "checkbox") {
    if (!optionsEqual(found.options, planned.options)) {
      return `options mismatch for ${planned.name}`;
    }
  }
  if (planned.type === "checkbox") {
    const expected = "Yes";
    if ((found.exportOnValue ?? "Yes") !== expected) {
      return `checkbox export value mismatch for ${planned.name}`;
    }
  }
  if (planned.type === "radio") {
    const plannedExports = planned.widgets.map((w) => (w.exportValue ?? "").trim());
    const foundExports = found.options ?? [];
    if (!optionsEqual(plannedExports, foundExports)) {
      return `radio export values mismatch for ${planned.name}`;
    }
  }
  if ((found.tooltip ?? null) !== (planned.tooltip || null)) {
    return `tooltip mismatch for ${planned.name}`;
  }
  if (!valuesEqual(found.value, planned.value)) {
    return `value mismatch for ${planned.name}`;
  }
  if (found.widgets.length !== planned.widgets.length) {
    return `widget count mismatch for ${planned.name}`;
  }
  for (let i = 0; i < planned.widgets.length; i += 1) {
    if (!widgetGeometryClose(planned.widgets[i]!, found.widgets[i]!)) {
      return `widget geometry mismatch for ${planned.name}#${i}`;
    }
  }
  return null;
}

/**
 * Compare ordered authoring fields to rediscovery (tab/order = discover order).
 */
export function assertRediscoverMatchesAuthoring(
  document: AuthoringDocument,
  rediscover: Extract<FormDiscoverResult, { ok: true }>,
): { ok: true } | { ok: false; message: string } {
  if (rediscover.pageCount !== document.pageCount || rediscover.unsupportedCount) return { ok: false, message: "Output page count or field support changed." };
  const planned = document.fields.slice().sort((a, b) => a.tabOrder - b.tabOrder);
  const found = rediscover.fields.filter(
    (field): field is SafeFormFieldDescriptor => field.supported,
  );
  if (found.length !== planned.length) {
    return {
      ok: false,
      message: `Generated form field count does not match the design (${found.length} vs ${planned.length}).`,
    };
  }
  for (let i = 0; i < planned.length; i += 1) {
    if (found[i]!.name !== planned[i]!.name) {
      return {
        ok: false,
        message: `Generated form field order does not match the design near ${planned[i]!.name}.`,
      };
    }
    const mismatch = fieldMatchesPlan(planned[i]!, found[i]!);
    if (mismatch) {
      return { ok: false, message: `Generated form failed preservation check: ${mismatch}` };
    }
  }
  return { ok: true };
}
