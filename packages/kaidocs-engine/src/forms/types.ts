export type SupportedFormFieldType =
  | "text"
  | "checkbox"
  | "radio"
  | "dropdown"
  | "option_list";

export type UnsupportedFormFieldType =
  | "signature"
  | "button"
  | "rich_text"
  | "password"
  | "file_select"
  | "editable_combo"
  | "unknown";

export type FormFieldAlignment = "left" | "center" | "right";

export type FormWidgetRect = {
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Safe field descriptor — no actions, scripts, HTML, or arbitrary PDF dictionaries. */
export type SafeFormFieldDescriptor = {
  id: string;
  name: string;
  type: SupportedFormFieldType;
  pageIndex: number;
  widgets: FormWidgetRect[];
  required: boolean;
  readOnly: boolean;
  multiline?: boolean;
  comb?: boolean;
  maxLength?: number | null;
  alignment?: FormFieldAlignment;
  options?: string[];
  multiSelect?: boolean;
  exportOnValue?: string;
  /** Optional /TU tooltip — WinAnsi-safe when present. */
  tooltip?: string | null;
  value: string | string[] | boolean | null;
  supported: true;
};

export type UnsupportedFormFieldDescriptor = {
  id: string;
  name: string;
  type: UnsupportedFormFieldType;
  pageIndex: number;
  widgets: FormWidgetRect[];
  reason: string;
  supported: false;
};

export type FormFieldDescriptor =
  | SafeFormFieldDescriptor
  | UnsupportedFormFieldDescriptor;

export type FormDiscoverResult =
  | {
      ok: true;
      pageCount: number;
      fields: FormFieldDescriptor[];
      supportedCount: number;
      unsupportedCount: number;
      blockFlatten: boolean;
      blockFlattenReason?: string;
    }
  | { ok: false; code: string; message: string };

export type FormFieldChange = {
  name: string;
  type: SupportedFormFieldType;
  value: string | string[] | boolean | null;
};

export type FormFillPlan = {
  changes: FormFieldChange[];
  flatten: boolean;
  requireComplete: boolean;
};

export type FormTransformationSummary = {
  supported_field_count: number;
  changed_field_count: number;
  required_complete: boolean;
  flattened: boolean;
};
