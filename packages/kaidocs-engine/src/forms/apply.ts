import {
  PDFCheckBox,
  PDFDocument,
  PDFName,
  PDFDict,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  StandardFonts,
} from "pdf-lib";
import { FORM_MAX_BYTES } from "./limits";
import { discoverFormFields } from "./discover";
import { loadFormPdf } from "./preflight";
import type { FormFieldChange, FormFillPlan, FormTransformationSummary } from "./types";
import { validateFillPlan, valuesEqual } from "./validate";

export type FormApplyResult = {
  bytes: Uint8Array;
  pageCount: number;
  summary: FormTransformationSummary;
};

function applyChange(
  form: ReturnType<PDFDocument["getForm"]>,
  change: FormFieldChange,
): void {
  switch (change.type) {
    case "text": {
      const field = form.getTextField(change.name);
      if (typeof change.value === "string") field.setText(change.value);
      else field.setText(undefined);
      return;
    }
    case "checkbox": {
      const field = form.getCheckBox(change.name);
      if (change.value === true) field.check();
      else field.uncheck();
      return;
    }
    case "radio": {
      const field = form.getRadioGroup(change.name);
      if (typeof change.value === "string" && change.value) field.select(change.value);
      else field.clear();
      return;
    }
    case "dropdown": {
      const field = form.getDropdown(change.name);
      if (typeof change.value === "string" && change.value) field.select(change.value);
      else field.clear();
      return;
    }
    case "option_list": {
      const field = form.getOptionList(change.name);
      const values = Array.isArray(change.value) ? change.value : [];
      if (values.length === 0) field.clear();
      else field.select(values);
      return;
    }
    default:
      throw new Error("Unsupported field change.");
  }
}

async function assertAppearancesUpdated(
  doc: PDFDocument,
  changedNames: readonly string[],
): Promise<void> {
  const form = doc.getForm();
  for (const name of changedNames) {
    const field = form.getField(name);
    if (
      field instanceof PDFTextField ||
      field instanceof PDFCheckBox ||
      field instanceof PDFRadioGroup ||
      field instanceof PDFDropdown ||
      field instanceof PDFOptionList
    ) {
      if (field.needsAppearancesUpdate()) {
        throw new Error("Field appearances were not generated for a changed field.");
      }
    }
  }
}

export async function applyFormFill(
  bytes: Uint8Array,
  plan: FormFillPlan,
): Promise<FormApplyResult> {
  const discovered = await discoverFormFields(bytes);
  if (!discovered.ok) throw new Error(discovered.message);

  if (discovered.unsupportedCount > 0 || discovered.blockFlatten) {
    throw new Error(
      discovered.blockFlattenReason ??
        "This form cannot be saved because it contains unsupported fields.",
    );
  }

  const supported = discovered.fields.filter(
    (field): field is Extract<typeof field, { supported: true }> => field.supported,
  );
  const validated = validateFillPlan(supported, {
    ...plan,
    requireComplete: plan.flatten || plan.requireComplete,
  });
  if (!validated.ok) throw new Error(validated.message);

  const doc = await loadFormPdf(bytes);
  const form = doc.getForm();
  if (form.hasXFA()) throw new Error("XFA forms are not supported.");

  for (const change of validated.changes) {
    applyChange(form, change);
  }

  const font = await doc.embedFont(StandardFonts.Helvetica);
  form.updateFieldAppearances(font);
  await assertAppearancesUpdated(doc, validated.changes.map((change) => change.name));

  if (plan.flatten) {
    if (!validated.requiredComplete) throw new Error("Required supported fields must be completed before flattening.");
    form.flatten({ updateFieldAppearances: false });
    const reopened = await PDFDocument.load(await doc.save(), {
      ignoreEncryption: false,
      updateMetadata: false,
    });
    const remaining = reopened.getForm().getFields().length;
    const widgetRemains = reopened.getPages().some(page => {
      const annots = page.node.Annots();
      if (!annots) return false;
      for (let i = 0; i < annots.size(); i++) {
        const annot = reopened.context.lookup(annots.get(i));
        if (annot instanceof PDFDict && annot.get(PDFName.of("Subtype")) === PDFName.of("Widget")) return true;
      }
      return false;
    });
    if (remaining > 0 || widgetRemains || reopened.getPageCount() !== discovered.pageCount) {
      throw new Error("Form flattening did not remove AcroForm fields as expected.");
    }
    const out = await reopened.save({ useObjectStreams: false });
    if (out.byteLength === 0 || out.byteLength > FORM_MAX_BYTES) {
      throw new Error("Generated form PDF exceeds size limits.");
    }
    return {
      bytes: out,
      pageCount: reopened.getPageCount(),
      summary: {
        supported_field_count: discovered.supportedCount,
        changed_field_count: validated.changes.length,
        required_complete: validated.requiredComplete,
        flattened: true,
      },
    };
  }

  const out = await doc.save({ useObjectStreams: false });
  if (out.byteLength === 0 || out.byteLength > FORM_MAX_BYTES) {
    throw new Error("Generated form PDF exceeds size limits.");
  }

  // Verify exact field identities, types, geometry and values after reopening.
  const reopened = await discoverFormFields(out);
  if (!reopened.ok || reopened.pageCount !== discovered.pageCount || reopened.fields.length !== supported.length || reopened.unsupportedCount) {
    throw new Error("Editable form save did not preserve the source form.");
  }
  const finalValues = new Map(validated.changes.map(change => [change.name, change.value]));
  const byName = new Map(reopened.fields.map(field => [field.name, field]));
  for (const source of supported) {
    const target = byName.get(source.name);
    if (!target?.supported) throw new Error("A form field was not preserved.");
    const { value: sourceValue, ...sourceMetadata } = source;
    const { value: targetValue, ...targetMetadata } = target;
    const expected = finalValues.has(source.name) ? finalValues.get(source.name) : sourceValue;
    if (JSON.stringify(sourceMetadata) !== JSON.stringify(targetMetadata) || !valuesEqual(expected, targetValue)) {
      throw new Error("A form field changed unexpectedly during save. No file was exported.");
    }
  }
  return {
    bytes: out,
    pageCount: reopened.pageCount,
    summary: {
      supported_field_count: discovered.supportedCount,
      changed_field_count: validated.changes.length,
      required_complete: validated.requiredComplete,
      flattened: false,
    },
  };
}
