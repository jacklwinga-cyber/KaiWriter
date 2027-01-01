import type { FormFieldAlignment, FormWidgetRect, SupportedFormFieldType } from "./types";
import { AUTHOR_MODEL_VERSION } from "./limits";

export type AuthoringFieldType = SupportedFormFieldType;

/** One widget on a page; radio groups carry per-widget export values. */
export type AuthoringWidget = FormWidgetRect & {
  exportValue?: string | undefined;
};

export type AuthoringField = {
  editorId: string;
  name: string;
  type: AuthoringFieldType;
  widgets: AuthoringWidget[];
  required: boolean;
  readOnly: boolean;
  tabOrder: number;
  multiline?: boolean | undefined;
  comb?: boolean | undefined;
  maxLength?: number | null | undefined;
  alignment?: FormFieldAlignment | undefined;
  options?: string[] | undefined;
  multiSelect?: boolean | undefined;
  /** Optional /TU tooltip preserved when discoverable and WinAnsi-safe. */
  tooltip?: string | null | undefined;
  /** Initial value set in design. */
  value: string | string[] | boolean | null;
};

export type AuthoringDocument = {
  modelVersion: typeof AUTHOR_MODEL_VERSION;
  pageCount: number;
  fields: AuthoringField[];
};

export type AuthoringPage = { x: number; y: number; width: number; height: number };
export type AuthoringSource = { ok: true; pages: AuthoringPage[] } | { ok: false; message: string };
export type AuthorApplyResult = { bytes: Uint8Array; pageCount: number; fieldCount: number; widgetCount: number };
