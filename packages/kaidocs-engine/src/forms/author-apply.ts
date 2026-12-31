/** Field creation adapted from KaiDocs Pro author-apply; never rebuild an existing form. */
import { PDFDocument, PDFName, PDFHexString, StandardFonts, TextAlignment, rgb, type PDFField, type PDFPage } from 'pdf-lib';
import type { AuthoringDocument, AuthoringField, AuthoringWidget, AuthorApplyResult } from './author-types';
import { validateAuthoringDocument } from './author-validate';
import { loadAuthoringSource } from './author-preflight';
import { assertRediscoverMatchesAuthoring } from './author-roundtrip';
import { discoverFormFields } from './discover';
import { FORM_MAX_BYTES } from './limits';

function widgetPdfRect(widget: AuthoringWidget, page: PDFPage) {
  const box = page.getCropBox();
  const width = widget.width * box.width, height = widget.height * box.height;
  if (width < 5 || height < 5) throw new Error('Field dimensions must be at least five PDF points.');
  // pdf-lib adds the border width to the rectangle and offsets the origin by half.
  return { x: box.x + widget.x * box.width + 0.5, y: box.y + widget.y * box.height + 0.5, width: width - 1, height: height - 1, borderWidth: 1, borderColor: rgb(0.2,0.3,0.4), backgroundColor: undefined };
}
function writeFieldTooltip(field: PDFField, tooltip?: string | null) {
  if (tooltip) field.acroField.dict.set(PDFName.of('TU'), PDFHexString.fromText(tooltip));
}
function applyFlags(
  field: {
    enableRequired: () => void;
    disableRequired: () => void;
    enableReadOnly: () => void;
    disableReadOnly: () => void;
  },
  authored: AuthoringField,
) {
  if (authored.required) field.enableRequired();
  else field.disableRequired();
  if (authored.readOnly) field.enableReadOnly();
  else field.disableReadOnly();
}

async function createFieldsFromPlan(
  doc: PDFDocument,
  fields: readonly AuthoringField[],
): Promise<void> {
  const form = doc.getForm();
  const pages = doc.getPages();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  if (form.getFields().length) throw new Error("Existing fields cannot be redesigned.");

  const ordered = fields.slice().sort((a, b) => a.tabOrder - b.tabOrder);

  for (const authored of ordered) {
    switch (authored.type) {
      case "text": {
        const field = form.createTextField(authored.name);
        applyFlags(field, authored);
        if (authored.multiline) field.enableMultiline();
        else field.disableMultiline();
        if (authored.maxLength != null && authored.maxLength > 0) {
          field.setMaxLength(authored.maxLength);
        }
        if (authored.comb) field.enableCombing();
        else field.disableCombing();
        if (authored.alignment === "center") field.setAlignment(TextAlignment.Center);
        else if (authored.alignment === "right") field.setAlignment(TextAlignment.Right);
        else field.setAlignment(TextAlignment.Left);
        for (const widget of authored.widgets) {
          const page = pages[widget.pageIndex]!;
          const rect = widgetPdfRect(widget, page);
          field.addToPage(page, { ...rect, font });
        }
        if (typeof authored.value === "string" && authored.value) {
          field.setText(authored.value);
        }
        writeFieldTooltip(field, authored.tooltip);
        break;
      }
      case "checkbox": {
        const field = form.createCheckBox(authored.name);
        applyFlags(field, authored);
        for (const widget of authored.widgets) {
          const page = pages[widget.pageIndex]!;
          const rect = widgetPdfRect(widget, page);
          field.addToPage(page, rect);
        }
        if (authored.value === true) field.check();
        else field.uncheck();
        writeFieldTooltip(field, authored.tooltip);
        break;
      }
      case "radio": {
        const field = form.createRadioGroup(authored.name);
        applyFlags(field, authored);
        for (const widget of authored.widgets) {
          const page = pages[widget.pageIndex]!;
          const rect = widgetPdfRect(widget, page);
          field.addOptionToPage(widget.exportValue!, page, rect);
        }
        if (typeof authored.value === "string" && authored.value) {
          field.select(authored.value);
        }
        writeFieldTooltip(field, authored.tooltip);
        break;
      }
      case "dropdown": {
        const field = form.createDropdown(authored.name);
        applyFlags(field, authored);
        field.setOptions(authored.options ?? []);
        field.disableEditing();
        for (const widget of authored.widgets) {
          const page = pages[widget.pageIndex]!;
          const rect = widgetPdfRect(widget, page);
          field.addToPage(page, { ...rect, font });
        }
        if (typeof authored.value === "string" && authored.value) {
          field.select(authored.value);
        }
        writeFieldTooltip(field, authored.tooltip);
        break;
      }
      case "option_list": {
        const field = form.createOptionList(authored.name);
        applyFlags(field, authored);
        field.setOptions(authored.options ?? []);
        if (authored.multiSelect) field.enableMultiselect();
        else field.disableMultiselect();
        for (const widget of authored.widgets) {
          const page = pages[widget.pageIndex]!;
          const rect = widgetPdfRect(widget, page);
          field.addToPage(page, { ...rect, font });
        }
        const values = Array.isArray(authored.value) ? authored.value : [];
        if (values.length) field.select(values);
        writeFieldTooltip(field, authored.tooltip);
        break;
      }
      default:
        throw new Error("Unsupported authored field type.");
    }
  }

  form.updateFieldAppearances(font);
}


export async function applyFormAuthor(bytes: Uint8Array, document: AuthoringDocument): Promise<AuthorApplyResult> {
  const validated = validateAuthoringDocument(document);
  if (!validated.ok) throw new Error(validated.message);
  const { doc, pages } = await loadAuthoringSource(bytes);
  if (pages.length !== document.pageCount) throw new Error('Page count changed since design opened.');
  await createFieldsFromPlan(doc, document.fields);
  const out = await doc.save({ useObjectStreams: false, addDefaultPage: false });
  if (!out.length || out.length > FORM_MAX_BYTES) throw new Error('Generated PDF exceeds the 25 MiB limit.');
  const reopened = await discoverFormFields(out);
  if (!reopened.ok) throw new Error('Generated form could not be reopened safely.');
  const match = assertRediscoverMatchesAuthoring(document, reopened);
  if (!match.ok) throw new Error(match.message);
  return { bytes: out, pageCount: pages.length, fieldCount: document.fields.length, widgetCount: document.fields.reduce((n,f) => n+f.widgets.length,0) };
}
