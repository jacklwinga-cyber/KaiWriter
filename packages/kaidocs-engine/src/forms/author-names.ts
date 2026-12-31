import { AUTHOR_MAX_FIELD_NAME_LENGTH } from "./limits";

/** Conservative AcroForm field-name grammar for authoring. */
const FIELD_NAME_RE = /^[A-Za-z][A-Za-z0-9_-]{0,127}$/;

export function validateAuthorFieldName(
  raw: string,
): { ok: true; name: string } | { ok: false; message: string } {
  const name = raw;
  if (!name) {
    return { ok: false, message: "Field name is required." };
  }
  if (name.length > AUTHOR_MAX_FIELD_NAME_LENGTH) {
    return {
      ok: false,
      message: `Field name must be at most ${AUTHOR_MAX_FIELD_NAME_LENGTH} characters.`,
    };
  }
  if (Array.from(name).some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) {
    return { ok: false, message: "Field name cannot contain control characters." };
  }
  if (!FIELD_NAME_RE.test(name)) {
    return {
      ok: false,
      message:
        "Field name must start with a letter and use only letters, digits, underscore or hyphen.",
    };
  }
  return { ok: true, name };
}

export function assertUniqueFieldNames(
  names: readonly string[],
): { ok: true } | { ok: false; message: string } {
  const seen = new Set<string>();
  for (const name of names) {
    const key = name.toLowerCase();
    if (seen.has(key)) {
      return { ok: false, message: "Field names must be unique within the form." };
    }
    seen.add(key);
  }
  return { ok: true };
}
