import {
  FORM_MAX_OPTION_LENGTH,
  FORM_MAX_TEXT_VALUE_LENGTH,
  FORM_WINANSI_MESSAGE,
} from "./limits";
import type {
  FormFieldChange,
  FormFillPlan,
  SafeFormFieldDescriptor,
} from "./types";
import { assertWinAnsiText } from "./text";

const hasControlExceptLF = (text: string) => Array.from(text).some(char => { const code = char.charCodeAt(0); return (code < 32 && code !== 10) || code === 127; });

export function assertFormPlainText(
  value: string,
  options: { multiline: boolean; maxLength: number; label?: string },
): { ok: true; text: string } | { ok: false; message: string } {
  const label = options.label ?? "Form text";
  const text = value.normalize("NFC").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (hasControlExceptLF(text)) {
    return { ok: false, message: `${label} contains control characters that are not allowed.` };
  }
  if (!options.multiline && text.includes("\n")) {
    return { ok: false, message: `${label} cannot contain line breaks.` };
  }
  if (text.length > options.maxLength) {
    return {
      ok: false,
      message: `${label} must be at most ${options.maxLength} characters.`,
    };
  }
  // WinAnsi preflight (allow LF for multiline by checking line-by-line).
  const lines = options.multiline ? text.split("\n") : [text];
  for (const line of lines) {
    const check = assertWinAnsiText(line, label, FORM_MAX_TEXT_VALUE_LENGTH);
    if (!check.ok) {
      return { ok: false, message: `${check.message} ${FORM_WINANSI_MESSAGE}` };
    }
  }
  return { ok: true, text };
}

export function validateFieldChange(
  descriptor: SafeFormFieldDescriptor,
  value: string | string[] | boolean | null,
): { ok: true; value: string | string[] | boolean | null } | { ok: false; message: string } {
  if (descriptor.readOnly) {
    return { ok: false, message: "Read-only fields cannot be changed." };
  }

  switch (descriptor.type) {
    case "text": {
      if (value != null && typeof value !== "string") {
        return { ok: false, message: "Text fields require a string value." };
      }
      const raw = value ?? "";
      const max =
        descriptor.maxLength != null && descriptor.maxLength > 0
          ? Math.min(descriptor.maxLength, FORM_MAX_TEXT_VALUE_LENGTH)
          : FORM_MAX_TEXT_VALUE_LENGTH;
      const checked = assertFormPlainText(raw, {
        multiline: Boolean(descriptor.multiline),
        maxLength: max,
      });
      if (!checked.ok) return checked;
      if (descriptor.comb && descriptor.maxLength != null) {
        if (checked.text.length > descriptor.maxLength) {
          return { ok: false, message: "Comb text exceeds maxLength." };
        }
      }
      return { ok: true, value: checked.text.length ? checked.text : null };
    }
    case "checkbox": {
      if (typeof value !== "boolean") {
        return { ok: false, message: "Checkbox values must be boolean." };
      }
      return { ok: true, value };
    }
    case "radio": {
      if (value != null && typeof value !== "string") {
        return { ok: false, message: "Radio values must be a string option." };
      }
      if (value == null || value === "") return { ok: true, value: null };
      if (!descriptor.options?.includes(value)) {
        return { ok: false, message: "Radio value is not an allow-listed option." };
      }
      if (value.length > FORM_MAX_OPTION_LENGTH) {
        return { ok: false, message: "Radio value is too long." };
      }
      return { ok: true, value };
    }
    case "dropdown": {
      if (value != null && typeof value !== "string") {
        return { ok: false, message: "Dropdown values must be a string option." };
      }
      if (value == null || value === "") return { ok: true, value: null };
      if (!descriptor.options?.includes(value)) {
        return { ok: false, message: "Dropdown value is not an allow-listed option." };
      }
      return { ok: true, value };
    }
    case "option_list": {
      if (value == null) return { ok: true, value: [] };
      if (!Array.isArray(value)) {
        return { ok: false, message: "Option list values must be an array." };
      }
      if (!descriptor.multiSelect && value.length > 1) {
        return { ok: false, message: "This option list allows only one selection." };
      }
      const options = descriptor.options ?? [];
      for (const item of value) {
        if (typeof item !== "string" || !options.includes(item)) {
          return { ok: false, message: "Option list contains a non-allow-listed value." };
        }
      }
      return { ok: true, value: [...new Set(value)] };
    }
    default:
      return { ok: false, message: "Unsupported field type." };
  }
}

export function validateFillPlan(
  descriptors: readonly SafeFormFieldDescriptor[],
  plan: FormFillPlan,
):
  | { ok: true; changes: FormFieldChange[]; requiredComplete: boolean }
  | { ok: false; message: string } {
  const byName = new Map(descriptors.map((item) => [item.name, item]));
  const changes: FormFieldChange[] = [];
  const seen = new Set<string>();

  for (const change of plan.changes) {
    if (seen.has(change.name)) {
      return { ok: false, message: "Duplicate field change." };
    }
    seen.add(change.name);
    const descriptor = byName.get(change.name);
    if (!descriptor || descriptor.type !== change.type) {
      return { ok: false, message: "Field change does not match the source form." };
    }
    const validated = validateFieldChange(descriptor, change.value);
    if (!validated.ok) return validated;
    changes.push({ name: change.name, type: change.type, value: validated.value });
  }

  const merged = new Map(descriptors.map((item) => [item.name, item.value]));
  for (const change of changes) merged.set(change.name, change.value);

  let requiredComplete = true;
  for (const descriptor of descriptors) {
    if (!descriptor.required) continue;
    const value = merged.get(descriptor.name);
    const empty =
      value == null ||
      value === false ||
      (typeof value === "string" && !value.trim()) ||
      (Array.isArray(value) && value.length === 0);
    if (empty) {
      requiredComplete = false;
      break;
    }
  }

  if (plan.requireComplete && !requiredComplete) {
    return {
      ok: false,
      message: "Required supported fields must be completed before flattening.",
    };
  }

  return { ok: true, changes, requiredComplete };
}

export function valuesEqual(
  a: string | string[] | boolean | null | undefined,
  b: string | string[] | boolean | null | undefined,
): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    const left = Array.isArray(a) ? a : [];
    const right = Array.isArray(b) ? b : [];
    if (left.length !== right.length) return false;
    return left.every((item, index) => item === right[index]);
  }
  return (a ?? null) === (b ?? null);
}
