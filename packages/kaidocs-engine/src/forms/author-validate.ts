/** New-form-only model validation adapted from KaiDocs Pro author-validate.ts. */
import { AUTHOR_MAX_DEFINITION_BYTES, AUTHOR_MAX_FIELDS, AUTHOR_MAX_OPTIONS_PER_FIELD, AUTHOR_MAX_OPTION_LENGTH, AUTHOR_MAX_WIDGETS, AUTHOR_MIN_WIDGET_SIZE, AUTHOR_MODEL_VERSION, FORM_MAX_PAGES, FORM_MAX_TEXT_VALUE_LENGTH } from './limits';
import { assertUniqueFieldNames, validateAuthorFieldName } from './author-names';
import type { AuthoringDocument, AuthoringField } from './author-types';
import { assertFormPlainText } from './validate';

type Check = { ok: true } | { ok: false; message: string };
const bad = (message: string): Check => ({ ok: false, message });
const good: Check = { ok: true };
const canonical = (value: unknown, max: number, multiline = false): value is string => {
  if (typeof value !== 'string') return false;
  const result = assertFormPlainText(value, { multiline, maxLength: max });
  return result.ok && result.text === value;
};
const option = (v: unknown): v is string => canonical(v, AUTHOR_MAX_OPTION_LENGTH) && v.length > 0 && v.trim() === v;
const uniqueOptions = (values: unknown): values is string[] => Array.isArray(values) && values.length > 0 && values.length <= AUTHOR_MAX_OPTIONS_PER_FIELD && values.every(option) && new Set(values.map(v => v.toLowerCase())).size === values.length;

export function validateAuthoringField(field: AuthoringField, pageCount: number): Check {
  if (!field || typeof field.name !== 'string' || !validateAuthorFieldName(field.name).ok) return bad('Use a unique field name starting with a letter (letters, digits, underscores or hyphens).');
  if (typeof field.editorId !== 'string' || !field.editorId || typeof field.required !== 'boolean' || typeof field.readOnly !== 'boolean') return bad('Invalid field definition.');
  if (!Array.isArray(field.widgets) || !field.widgets.length || (field.type !== 'radio' && field.widgets.length !== 1)) return bad('Each field needs one widget; radio groups need one per option.');
  for (const w of field.widgets) {
    if (!w || !Number.isInteger(w.pageIndex) || w.pageIndex < 0 || w.pageIndex >= pageCount || ![w.x,w.y,w.width,w.height].every(Number.isFinite) || w.x < 0 || w.y < 0 || w.width < AUTHOR_MIN_WIDGET_SIZE || w.height < AUTHOR_MIN_WIDGET_SIZE || w.x + w.width > 1 || w.y + w.height > 1) return bad('Field position and size must fit on its page (minimum 1%).');
    if (field.type !== 'radio' && w.exportValue !== undefined) return bad('Only radio widgets have custom option values.');
  }
  if (field.tooltip != null && field.tooltip !== '' && !option(field.tooltip)) return bad('Tooltip must be plain Western European text without leading/trailing spaces (up to 200 characters).');
  if (field.type !== 'text' && [field.multiline, field.comb, field.maxLength, field.alignment].some(v => v !== undefined)) return bad('Text settings are only allowed on text fields.');
  if (field.type !== 'option_list' && field.multiSelect !== undefined) return bad('Multi-select is only allowed on lists.');
  if (field.type !== 'dropdown' && field.type !== 'option_list' && field.options !== undefined) return bad('Options are only allowed on choice fields.');
  if (field.required && field.readOnly && (field.value === null || field.value === false || field.value === '' || (typeof field.value === 'string' && !field.value.trim()) || (Array.isArray(field.value) && !field.value.length))) return bad('A required read-only field must have an initial value.');
  switch (field.type) {
    case 'text': {
      if ([field.multiline, field.comb].some(v => v !== undefined && typeof v !== 'boolean') || (field.alignment !== undefined && !['left','center','right'].includes(field.alignment))) return bad('Invalid text settings.');
      if (field.maxLength != null && (!Number.isInteger(field.maxLength) || field.maxLength < 1 || field.maxLength > FORM_MAX_TEXT_VALUE_LENGTH)) return bad('Maximum text length must be an integer from 1 to 2000.');
      if (field.comb && (field.multiline || field.maxLength == null)) return bad('Comb text requires a maximum length and cannot be multiline.');
      if (field.value !== null && !canonical(field.value, field.maxLength ?? FORM_MAX_TEXT_VALUE_LENGTH, Boolean(field.multiline))) return bad('Initial text exceeds its limit or uses unsupported characters.');
      return good;
    }
    case 'checkbox': return typeof field.value === 'boolean' ? good : bad('Checkbox value must be boolean.');
    case 'radio': {
      const options = field.widgets.map(w => w.exportValue);
      if (options.length < 2 || !uniqueOptions(options)) return bad('Radio groups need at least two unique, nonempty options.');
      return field.value === null || (typeof field.value === 'string' && options.includes(field.value)) ? good : bad('Choose a valid initial radio option.');
    }
    case 'dropdown':
    case 'option_list':
      if (!uniqueOptions(field.options)) return bad('Enter unique, nonempty choice options (up to 200).');
      if (field.type === 'dropdown') return field.value === null || (typeof field.value === 'string' && field.options.includes(field.value)) ? good : bad('Choose a valid initial dropdown option.');
      if (field.multiSelect !== undefined && typeof field.multiSelect !== 'boolean') return bad('Invalid multi-select setting.');
      return Array.isArray(field.value) && field.value.every(v => typeof v === 'string' && field.options!.includes(v)) && new Set(field.value).size === field.value.length && (field.multiSelect || field.value.length <= 1) ? good : bad('Choose valid initial list options.');
    default: return bad('Unsupported field type.');
  }
}

export function validateAuthoringDocument(document: AuthoringDocument): Check {
  if (!document || document.modelVersion !== AUTHOR_MODEL_VERSION || !Number.isInteger(document.pageCount) || document.pageCount < 1 || document.pageCount > FORM_MAX_PAGES || !Array.isArray(document.fields)) return bad('Invalid form design.');
  if (!document.fields.length || document.fields.length > AUTHOR_MAX_FIELDS) return bad('Add 1–250 fields before saving.');
  let widgets = 0;
  const ids = new Set<string>();
  for (const [index, field] of document.fields.entries()) {
    const check = validateAuthoringField(field, document.pageCount);
    if (!check.ok) return check;
    if (field.tabOrder !== index || ids.has(field.editorId)) return bad('Invalid field order or duplicate field identity.');
    ids.add(field.editorId);
    widgets += field.widgets.length;
    if (widgets > AUTHOR_MAX_WIDGETS) return bad('Up to 500 widgets are supported.');
  }
  const unique = assertUniqueFieldNames(document.fields.map(f => f.name));
  if (!unique.ok) return unique;
  try {
    if (new TextEncoder().encode(JSON.stringify(document)).length > AUTHOR_MAX_DEFINITION_BYTES) return bad('Form design exceeds the size limit.');
  } catch { return bad('Invalid form design.'); }
  return good;
}
