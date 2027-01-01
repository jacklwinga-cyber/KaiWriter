import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFOptionList,
  PDFRadioGroup,
  PDFSignature,
  PDFString,
  PDFTextField,
  TextAlignment,
  type PDFField,
  type PDFPage,
} from "pdf-lib";
import {
  FORM_MAX_BYTES,
  FORM_MAX_FIELD_NAME_LENGTH,
  FORM_MAX_FIELDS,
  FORM_MAX_OPTION_LENGTH,
  FORM_MAX_OPTIONS_PER_FIELD,
  FORM_MAX_PAGES,
  FORM_MAX_TEXT_VALUE_LENGTH,
  FORM_MAX_WIDGETS,
} from "./limits";
import { inspectPdfForFormFill, inspectParsedForm } from "./preflight";
import type {
  FormDiscoverResult,
  FormFieldAlignment,
  FormFieldDescriptor,
  FormWidgetRect,
  SafeFormFieldDescriptor,
  UnsupportedFormFieldDescriptor,
} from "./types";
import { pdfPointToCanonical, type PageBox } from "./geometry";
import { assertWinAnsiText } from "./text";

function pageBox(page: PDFPage): PageBox {
  const crop = page.getCropBox();
  return { x: crop.x, y: crop.y, width: crop.width, height: crop.height };
}

function buildPageRefMap(doc: PDFDocument): Map<string, number> {
  const map = new Map<string, number>();
  const pages = doc.getPages();
  for (let i = 0; i < pages.length; i += 1) {
    map.set(pages[i]!.ref.toString(), i);
  }
  return map;
}

function hasUnsafeText(value: string): boolean {
  return Array.from(value).some(char => {
    const code = char.codePointAt(0)!;
    return code < 32 || code === 127 || (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069);
  });
}

function sanitizeName(name: string): string | null {
  const trimmed = name.normalize("NFC").replace(/\0/g, "").trim();
  if (trimmed !== name) return null;
  if (!trimmed || trimmed.length > FORM_MAX_FIELD_NAME_LENGTH) return null;
  if (hasUnsafeText(trimmed)) return null;
  return trimmed;
}

function sanitizeOption(value: string): string | null {
  const trimmed = value.normalize("NFC").replace(/\0/g, "").trim();
  if (trimmed !== value) return null;
  if (!trimmed || trimmed.length > FORM_MAX_OPTION_LENGTH) return null;
  if (hasUnsafeText(trimmed)) return null;
  return trimmed;
}

function widgetsForField(
  field: { acroField: { getWidgets: () => Array<{ getRectangle: () => { x: number; y: number; width: number; height: number }; P: () => { toString: () => string } | undefined }> } },
  pageRefMap: Map<string, number>,
  pages: PDFPage[],
): { widgets: FormWidgetRect[]; pageIndex: number } | { error: string } {
  const raw = field.acroField.getWidgets();
  if (raw.length === 0) return { error: "Field has no widgets." };
  const widgets: FormWidgetRect[] = [];
  let pageIndex = -1;
  for (const widget of raw) {
    const pageRef = widget.P();
    if (!pageRef) return { error: "Widget has no page reference." };
    const index = pageRefMap.get(pageRef.toString());
    if (index == null) return { error: "Widget page reference is ambiguous." };
    if (pageIndex < 0) pageIndex = index;
    else if (pageIndex !== index) {
      // Multi-page widgets for one field: keep primary as first widget's page.
    }
    const page = pages[index]!;
    const box = pageBox(page);
    if (box.width <= 0 || box.height <= 0) {
      return { error: "Page CropBox is invalid." };
    }
    const rect = widget.getRectangle();
    if (
      !Number.isFinite(rect.x) ||
      !Number.isFinite(rect.y) ||
      !Number.isFinite(rect.width) ||
      !Number.isFinite(rect.height) ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      return { error: "Widget rectangle is invalid." };
    }
    const bl = pdfPointToCanonical(rect.x, rect.y, box);
    const tr = pdfPointToCanonical(rect.x + rect.width, rect.y + rect.height, box);
    widgets.push({
      pageIndex: index,
      x: Math.min(bl.x, tr.x),
      y: Math.min(bl.y, tr.y),
      width: Math.abs(tr.x - bl.x),
      height: Math.abs(tr.y - bl.y),
    });
  }
  return { widgets, pageIndex };
}

function alignmentFromText(field: PDFTextField): FormFieldAlignment {
  try {
    const alignment = field.getAlignment();
    if (alignment === TextAlignment.Center) return "center";
    if (alignment === TextAlignment.Right) return "right";
  } catch {
    /* default */
  }
  return "left";
}

type AcroDictField = PDFField & {
  acroField: {
    dict: {
      lookup: (name: ReturnType<typeof PDFName.of>) => unknown;
      lookupMaybe: (
        name: ReturnType<typeof PDFName.of>,
        ...types: unknown[]
      ) => unknown;
    };
  };
};

function decodePdfText(value: unknown): string | null {
  if (value instanceof PDFHexString || value instanceof PDFString) {
    try {
      return value.decodeText();
    } catch {
      return null;
    }
  }
  return null;
}

/** Read optional /TU tooltip; reject unsafe glyphs by returning a sentinel error string. */
function readTooltip(field: PDFField): { tooltip: string | null } | { error: string } {
  try {
    const raw = (field as AcroDictField).acroField.dict.lookup(PDFName.of("TU"));
    const text = decodePdfText(raw);
    if (text == null || text === "") return { tooltip: null };
    const clean = sanitizeOption(text);
    if (!clean) return { error: "Field tooltip is unsafe or empty after sanitisation." };
    const win = assertWinAnsiText(clean, "tooltip", FORM_MAX_OPTION_LENGTH);
    if (!win.ok) return { error: "Field tooltip uses unsupported characters." };
    return { tooltip: clean };
  } catch {
    return { tooltip: null };
  }
}

function unsupported(
  id: string,
  name: string,
  type: UnsupportedFormFieldDescriptor["type"],
  pageIndex: number,
  widgets: FormWidgetRect[],
  reason: string,
): UnsupportedFormFieldDescriptor {
  return { id, name, type, pageIndex, widgets, reason, supported: false };
}

export async function discoverFormFields(
  bytes: Uint8Array,
): Promise<FormDiscoverResult> {
  const preflight = inspectPdfForFormFill(bytes, {
    maxBytes: FORM_MAX_BYTES,
    maxPages: FORM_MAX_PAGES,
  });
  if (!preflight.ok) {
    return { ok: false, code: preflight.reason, message: preflight.message };
  }

  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, {
      ignoreEncryption: false,
      updateMetadata: false,
      throwOnInvalidObject: true,
    });
  } catch {
    return {
      ok: false,
      code: "load_failed",
      message: "The PDF could not be loaded for form discovery.",
    };
  }

  const parsed = inspectParsedForm(doc);
  if (!parsed.ok) return { ok: false, code: parsed.reason, message: parsed.message };
  const pageCount = parsed.pageCount;

  let form;
  try {
    form = doc.getForm();
  } catch {
    return {
      ok: false,
      code: "no_acroform",
      message: "This PDF has no standard AcroForm to fill.",
    };
  }

  if (form.hasXFA()) {
    return { ok: false, code: "xfa", message: "XFA forms are not supported." };
  }

  const pages = doc.getPages();
  const pageRefMap = buildPageRefMap(doc);
  const fields: FormFieldDescriptor[] = [];
  let widgetTotal = 0;
  let supportedCount = 0;
  let unsupportedCount = 0;
  let blockFlatten = false;
  let blockFlattenReason: string | undefined;

  const rawFields = form.getFields();
  const names = new Set<string>();
  if (rawFields.length > FORM_MAX_FIELDS) {
    return {
      ok: false,
      code: "too_many_fields",
      message: `Forms with more than ${FORM_MAX_FIELDS} fields cannot be filled.`,
    };
  }

  for (const field of rawFields) {
    const name = sanitizeName(field.getName());
    if (!name) {
      return {
        ok: false,
        code: "malformed_field",
        message: "A form field has an unsafe or empty name.",
      };
    }
    if (names.has(name)) return { ok: false, code: "duplicate_field", message: "Duplicate field names cannot safely be filled." };
    names.add(name);
    const id = name;
    const widgetInfo = widgetsForField(field, pageRefMap, pages);
    if ("error" in widgetInfo) {
      return { ok: false, code: "malformed_field", message: widgetInfo.error };
    }
    widgetTotal += widgetInfo.widgets.length;
    if (widgetTotal > FORM_MAX_WIDGETS) {
      return {
        ok: false,
        code: "too_many_widgets",
        message: `Forms with more than ${FORM_MAX_WIDGETS} widgets cannot be filled.`,
      };
    }

    // Soft read: unsafe tooltips stay null here; authoring fidelity check blocks redesign separately.
    const tooltipInfo = readTooltip(field);
    const tooltip = "error" in tooltipInfo ? null : tooltipInfo.tooltip;

    if (field instanceof PDFSignature) {
      unsupportedCount += 1;
      blockFlatten = true;
      blockFlattenReason =
        "This form includes signature fields that cannot be safely flattened here. Use Fill & Sign for a personal appearance, or Request signatures for AES.";
      fields.push(
        unsupported(
          id,
          name,
          "signature",
          widgetInfo.pageIndex,
          widgetInfo.widgets,
          "AcroForm signature widgets stay read-only here. Place a personal mark with Fill & Sign, or use Request signatures for a ceremony.",
        ),
      );
      continue;
    }

    if (field.constructor.name === "PDFButton") {
      unsupportedCount += 1;
      blockFlatten = true;
      blockFlattenReason =
        "This form includes push-button fields that cannot be safely flattened.";
      fields.push(
        unsupported(
          id,
          name,
          "button",
          widgetInfo.pageIndex,
          widgetInfo.widgets,
          "Push-button fields are not supported for filling.",
        ),
      );
      continue;
    }

    if (field instanceof PDFTextField) {
      if (field.isPassword()) {
        unsupportedCount += 1;
        blockFlatten = true;
        blockFlattenReason = "Password fields cannot be safely filled or redesigned.";
        fields.push(
          unsupported(
            id,
            name,
            "password",
            widgetInfo.pageIndex,
            widgetInfo.widgets,
            "Password fields are not supported.",
          ),
        );
        continue;
      }
      if (field.isFileSelector()) {
        unsupportedCount += 1;
        blockFlatten = true;
        blockFlattenReason = "File-selection fields cannot be safely filled or redesigned.";
        fields.push(
          unsupported(
            id,
            name,
            "file_select",
            widgetInfo.pageIndex,
            widgetInfo.widgets,
            "File-selection fields are not supported.",
          ),
        );
        continue;
      }
      if (field.isRichFormatted()) {
        unsupportedCount += 1;
        blockFlatten = true;
        blockFlattenReason = "Rich-text fields cannot be safely filled or flattened.";
        fields.push(
          unsupported(
            id,
            name,
            "rich_text",
            widgetInfo.pageIndex,
            widgetInfo.widgets,
            "Rich-text fields are not supported.",
          ),
        );
        continue;
      }

      let textValue: string | null;
      try {
        textValue = field.getText() ?? null;
      } catch {
        unsupportedCount += 1;
        blockFlatten = true;
        blockFlattenReason = "A text field value could not be read (possibly rich text).";
        fields.push(
          unsupported(
            id,
            name,
            "rich_text",
            widgetInfo.pageIndex,
            widgetInfo.widgets,
            "This text field value could not be read safely.",
          ),
        );
        continue;
      }
      if (textValue && textValue.length > FORM_MAX_TEXT_VALUE_LENGTH) {
        return {
          ok: false,
          code: "value_too_long",
          message: "A text field value exceeds the application limit.",
        };
      }

      const maxLength = field.getMaxLength() ?? null;
      const comb = field.isCombed();
      if (comb && (maxLength == null || maxLength <= 0)) {
        unsupportedCount += 1;
        blockFlatten = true;
        blockFlattenReason = "A comb text field is missing a valid maxLength.";
        fields.push(
          unsupported(
            id,
            name,
            "unknown",
            widgetInfo.pageIndex,
            widgetInfo.widgets,
            "Comb text fields require a valid maxLength.",
          ),
        );
        continue;
      }

      const descriptor: SafeFormFieldDescriptor = {
        id,
        name,
        type: "text",
        pageIndex: widgetInfo.pageIndex,
        widgets: widgetInfo.widgets,
        required: field.isRequired(),
        readOnly: field.isReadOnly(),
        multiline: field.isMultiline(),
        comb,
        maxLength,
        alignment: alignmentFromText(field),
        tooltip,
        value: textValue,
        supported: true,
      };
      supportedCount += 1;
      fields.push(descriptor);
      continue;
    }

    if (field instanceof PDFCheckBox) {
      let exportOnValue = "Yes";
      try {
        // pdf-lib stores on-value internally; default Yes when unavailable.
        const on = (field as PDFCheckBox & { acroField: { getOnValue?: () => { decodeText?: () => string } | undefined } }).acroField.getOnValue?.();
        const decoded = on && "decodeText" in on && typeof on.decodeText === "function"
          ? on.decodeText()
          : null;
        if (decoded) exportOnValue = decoded;
      } catch {
        exportOnValue = "Yes";
      }
      const descriptor: SafeFormFieldDescriptor = {
        id,
        name,
        type: "checkbox",
        pageIndex: widgetInfo.pageIndex,
        widgets: widgetInfo.widgets,
        required: field.isRequired(),
        readOnly: field.isReadOnly(),
        exportOnValue,
        tooltip,
        value: field.isChecked(),
        supported: true,
      };
      supportedCount += 1;
      fields.push(descriptor);
      continue;
    }

    if (field instanceof PDFRadioGroup) {
      const optionsRaw = field.getOptions();
      if (optionsRaw.length > FORM_MAX_OPTIONS_PER_FIELD) {
        return {
          ok: false,
          code: "too_many_options",
          message: `A radio group exceeds ${FORM_MAX_OPTIONS_PER_FIELD} options.`,
        };
      }
      const options: string[] = [];
      for (const option of optionsRaw) {
        const clean = sanitizeOption(option);
        if (!clean) {
          return {
            ok: false,
            code: "malformed_option",
            message: "A radio option is unsafe or empty.",
          };
        }
        if (options.includes(clean)) {
          return {
            ok: false,
            code: "duplicate_option",
            message: "A radio group has duplicate options.",
          };
        }
        options.push(clean);
      }
      const selected = field.getSelected() ?? null;
      if (selected && !options.includes(selected)) {
        return {
          ok: false,
          code: "invalid_selection",
          message: "A radio selection is not in the allow-list.",
        };
      }
      const descriptor: SafeFormFieldDescriptor = {
        id,
        name,
        type: "radio",
        pageIndex: widgetInfo.pageIndex,
        widgets: widgetInfo.widgets,
        required: field.isRequired(),
        readOnly: field.isReadOnly(),
        options,
        tooltip,
        value: selected,
        supported: true,
      };
      supportedCount += 1;
      fields.push(descriptor);
      continue;
    }

    if (field instanceof PDFDropdown) {
      if (field.isEditable()) {
        unsupportedCount += 1;
        blockFlatten = true;
        blockFlattenReason = "Editable combo boxes are not supported.";
        fields.push(
          unsupported(
            id,
            name,
            "editable_combo",
            widgetInfo.pageIndex,
            widgetInfo.widgets,
            "Editable combo boxes are not supported.",
          ),
        );
        continue;
      }
      const optionsRaw = field.getOptions();
      if (optionsRaw.length > FORM_MAX_OPTIONS_PER_FIELD) {
        return {
          ok: false,
          code: "too_many_options",
          message: `A dropdown exceeds ${FORM_MAX_OPTIONS_PER_FIELD} options.`,
        };
      }
      const options: string[] = [];
      for (const option of optionsRaw) {
        const clean = sanitizeOption(option);
        if (!clean) {
          return {
            ok: false,
            code: "malformed_option",
            message: "A dropdown option is unsafe or empty.",
          };
        }
        options.push(clean);
      }
      if (new Set(options).size !== options.length || field.isMultiselect()) return { ok: false, code: "unsupported_selection", message: "Ambiguous or multi-select dropdowns are not supported." };
      const selected = field.getSelected();
      const value = selected.length > 0 ? selected[0]! : null;
      if (value && !options.includes(value)) {
        return {
          ok: false,
          code: "invalid_selection",
          message: "A dropdown selection is not in the allow-list.",
        };
      }
      const descriptor: SafeFormFieldDescriptor = {
        id,
        name,
        type: "dropdown",
        pageIndex: widgetInfo.pageIndex,
        widgets: widgetInfo.widgets,
        required: field.isRequired(),
        readOnly: field.isReadOnly(),
        options,
        tooltip,
        value,
        supported: true,
      };
      supportedCount += 1;
      fields.push(descriptor);
      continue;
    }

    if (field instanceof PDFOptionList) {
      const optionsRaw = field.getOptions();
      if (optionsRaw.length > FORM_MAX_OPTIONS_PER_FIELD) {
        return {
          ok: false,
          code: "too_many_options",
          message: `An option list exceeds ${FORM_MAX_OPTIONS_PER_FIELD} options.`,
        };
      }
      const options: string[] = [];
      for (const option of optionsRaw) {
        const clean = sanitizeOption(option);
        if (!clean) {
          return {
            ok: false,
            code: "malformed_option",
            message: "An option-list value is unsafe or empty.",
          };
        }
        options.push(clean);
      }
      const selected = field.getSelected();
      if (new Set(options).size !== options.length || selected.some(item => !options.includes(item))) return { ok: false, code: "invalid_selection", message: "Ambiguous option list cannot safely be filled." };
      const descriptor: SafeFormFieldDescriptor = {
        id,
        name,
        type: "option_list",
        pageIndex: widgetInfo.pageIndex,
        widgets: widgetInfo.widgets,
        required: field.isRequired(),
        readOnly: field.isReadOnly(),
        options,
        multiSelect: field.isMultiselect(),
        tooltip,
        value: selected,
        supported: true,
      };
      supportedCount += 1;
      fields.push(descriptor);
      continue;
    }

    unsupportedCount += 1;
    blockFlatten = true;
    blockFlattenReason = "This form includes unsupported field types.";
    fields.push(
      unsupported(
        id,
        name,
        "unknown",
        widgetInfo.pageIndex,
        widgetInfo.widgets,
        "This field type is not supported for filling.",
      ),
    );
  }

  if (supportedCount === 0 && unsupportedCount === 0) {
    return {
      ok: false,
      code: "no_fields",
      message: "This AcroForm does not contain any fields.",
    };
  }

  if (new TextEncoder().encode(JSON.stringify(fields)).length > 512 * 1024) return { ok: false, code: "descriptor_limit", message: "Form fields exceed the descriptor limit." };
  return {
    ok: true,
    pageCount,
    fields,
    supportedCount,
    unsupportedCount,
    blockFlatten,
    ...(blockFlattenReason ? { blockFlattenReason } : {}),
  };
}
