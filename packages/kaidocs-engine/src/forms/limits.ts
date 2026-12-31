export const FORM_MAX_BYTES = 25 * 1024 * 1024;
export const FORM_MAX_PAGES = 100;
export const FORM_MAX_FIELDS = 500;
export const FORM_MAX_WIDGETS = 1_000;
export const FORM_MAX_OPTIONS_PER_FIELD = 500;
export const FORM_MAX_FIELD_NAME_LENGTH = 200;
export const FORM_MAX_OPTION_LENGTH = 200;
export const FORM_MAX_TEXT_VALUE_LENGTH = 2_000;
export const FORM_MAX_DESCRIPTOR_BYTES = 512 * 1024;
export const FORM_WORKER_TIMEOUT_MS = 90_000;
export const FORM_SAVE_WATCHDOG_MS = 90_000;

/** Phase 1C5B authoring limits (stricter than fill discovery where noted). */
export const AUTHOR_MODEL_VERSION = 1;
export const AUTHOR_MAX_FIELDS = 250;
export const AUTHOR_MAX_WIDGETS = 500;
export const AUTHOR_MAX_OPTIONS_PER_FIELD = 200;
export const AUTHOR_MAX_FIELD_NAME_LENGTH = 128;
export const AUTHOR_MAX_OPTION_LENGTH = 512;
export const AUTHOR_MAX_DEFINITION_BYTES = 256 * 1024;
export const AUTHOR_MIN_WIDGET_SIZE = 0.01;

export const FORM_WINANSI_MESSAGE =
  "Form text must use characters supported by Helvetica (WinAnsi). Universal Unicode form filling is not available in this phase.";
