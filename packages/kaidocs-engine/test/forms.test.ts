import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { applyFormFill } from "../src/forms/apply";
import { discoverFormFields } from "../src/forms/discover";
import { inspectPdfForFormFill } from "../src/forms/preflight";
import {
  assertFormPlainText,
  validateFieldChange,
  validateFillPlan,
  valuesEqual,
} from "../src/forms/validate";
import type { SafeFormFieldDescriptor } from "../src/forms/types";

async function buildFixture(options?: {
  withJs?: boolean;
  fillRequired?: boolean;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([400, 500]);
  const form = doc.getForm();
  const text = form.createTextField("name");
  text.setText("Alpha");
  text.addToPage(page, { x: 40, y: 400, width: 160, height: 20, font });
  const required = form.createTextField("required_text");
  required.enableRequired();
  if (options?.fillRequired) required.setText("Zeta");
  required.addToPage(page, { x: 40, y: 360, width: 160, height: 20, font });
  const box = form.createCheckBox("agree");
  box.addToPage(page, { x: 40, y: 320, width: 14, height: 14 });
  const radio = form.createRadioGroup("tier");
  radio.addOptionToPage("A", page, { x: 40, y: 280, width: 12, height: 12 });
  radio.addOptionToPage("B", page, { x: 70, y: 280, width: 12, height: 12 });
  const dropdown = form.createDropdown("region");
  dropdown.addOptions(["North", "South"]);
  dropdown.addToPage(page, { x: 40, y: 240, width: 120, height: 20, font });
  const list = form.createOptionList("tags");
  list.addOptions(["one", "two"]);
  list.enableMultiselect();
  list.addToPage(page, { x: 40, y: 160, width: 120, height: 50, font });
  form.updateFieldAppearances(font);
  let bytes = await doc.save({ useObjectStreams: false });
  if (options?.withJs) {
    const text = new TextDecoder("latin1").decode(bytes);
    const injected = text.replace("%%EOF", "/JavaScript (app.alert)%%EOF");
    const out = new Uint8Array(injected.length);
    for (let i = 0; i < injected.length; i += 1) {
      out[i] = injected.charCodeAt(i) & 0xff;
    }
    bytes = out;
  }
  return bytes;
}

describe("form preflight", () => {
  it("accepts a standard AcroForm", async () => {
    const bytes = await buildFixture();
    const result = inspectPdfForFormFill(bytes, { pageCount: 1 });
    expect(result.ok).toBe(true);
  });

  it("blocks JavaScript", async () => {
    const bytes = await buildFixture({ withJs: true });
    const result = inspectPdfForFormFill(bytes);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("javascript");
  });
});

describe("form discovery and apply", () => {
  it("discovers supported field types", async () => {
    const bytes = await buildFixture();
    const result = await discoverFormFields(bytes);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.supportedCount).toBeGreaterThanOrEqual(5);
    const types = new Set(
      result.fields.filter((field) => field.supported).map((field) => field.type),
    );
    expect(types.has("text")).toBe(true);
    expect(types.has("checkbox")).toBe(true);
    expect(types.has("radio")).toBe(true);
    expect(types.has("dropdown")).toBe(true);
    expect(types.has("option_list")).toBe(true);
  });

  it("fills and flattens with required completion", async () => {
    const bytes = await buildFixture();
    const filled = await applyFormFill(bytes, {
      changes: [
        { name: "required_text", type: "text", value: "Zeta" },
        { name: "agree", type: "checkbox", value: true },
        { name: "tier", type: "radio", value: "B" },
        { name: "region", type: "dropdown", value: "South" },
        { name: "tags", type: "option_list", value: ["one"] },
      ],
      flatten: false,
      requireComplete: false,
    });
    expect(filled.summary.flattened).toBe(false);
    expect(filled.summary.changed_field_count).toBe(5);

    const flat = await applyFormFill(bytes, {
      changes: [{ name: "required_text", type: "text", value: "Zeta" }],
      flatten: true,
      requireComplete: true,
    });
    expect(flat.summary.flattened).toBe(true);
    const reopened = await PDFDocument.load(flat.bytes);
    expect(reopened.getForm().getFields()).toHaveLength(0);
  });

  it("rejects flatten when required fields are empty", async () => {
    const bytes = await buildFixture();
    await expect(
      applyFormFill(bytes, {
        changes: [],
        flatten: true,
        requireComplete: true,
      }),
    ).rejects.toThrow(/Required supported fields/);
  });
});

describe("form validation", () => {
  const textField: SafeFormFieldDescriptor = {
    id: "name",
    name: "name",
    type: "text",
    pageIndex: 0,
    widgets: [{ pageIndex: 0, x: 0.1, y: 0.1, width: 0.2, height: 0.05 }],
    required: false,
    readOnly: false,
    multiline: false,
    value: null,
    supported: true,
  };

  it("rejects invented dropdown options", () => {
    const field: SafeFormFieldDescriptor = {
      ...textField,
      type: "dropdown",
      options: ["North", "South"],
    };
    const result = validateFieldChange(field, "West");
    expect(result.ok).toBe(false);
  });

  it("rejects unsupported WinAnsi glyphs", () => {
    const result = assertFormPlainText("你好", {
      multiline: false,
      maxLength: 100,
    });
    expect(result.ok).toBe(false);
  });

  it("tracks dirty equality", () => {
    expect(valuesEqual(["a", "b"], ["a", "b"])).toBe(true);
    expect(valuesEqual(["a"], ["b"])).toBe(false);
  });

  it("allows editable save with empty required fields", () => {
    const required: SafeFormFieldDescriptor = {
      ...textField,
      name: "required_text",
      required: true,
    };
    const plan = validateFillPlan([required], {
      changes: [],
      flatten: false,
      requireComplete: false,
    });
    expect(plan.ok).toBe(true);
    if (plan.ok) expect(plan.requiredComplete).toBe(false);
  });
});

describe('consolidation hardening', () => {
  it('accepts forms whose dictionaries are stored inside compressed object streams', async () => {
    const source = await PDFDocument.load(await buildFixture());
    const compressed = await source.save({ useObjectStreams: true });
    const found = await discoverFormFields(compressed);
    expect(found.ok).toBe(true);
    const filled = await applyFormFill(compressed, { changes: [{ name: 'name', type: 'text', value: 'Jackson £' }], flatten: false, requireComplete: false });
    const reopened = await PDFDocument.load(filled.bytes);
    expect(reopened.getForm().getTextField('name').getText()).toBe('Jackson £');
    expect(source.getForm().getTextField('name').getText()).toBe('Alpha');
  });

  it('blocks compressed document actions even without a plain-text token', async () => {
    const { PDFName } = await import('pdf-lib');
    const doc = await PDFDocument.load(await buildFixture());
    doc.catalog.set(PDFName.of('OpenAction'), doc.context.register(doc.context.obj({ S: 'JavaScript', JS: 'alert' })));
    const bytes = await doc.save({ useObjectStreams: true });
    expect(new TextDecoder().decode(bytes)).not.toContain('/OpenAction');
    const found = await discoverFormFields(bytes);
    expect(found.ok).toBe(false);
    await expect(applyFormFill(bytes, { changes: [], flatten: false, requireComplete: false })).rejects.toThrow();
  });

  it('rejects XFA before pdf-lib can silently remove it', async () => {
    const { PDFName, PDFDict } = await import('pdf-lib');
    const doc = await PDFDocument.load(await buildFixture());
    const acro = doc.catalog.lookup(PDFName.of('AcroForm'), PDFDict);
    acro.set(PDFName.of('XFA'), doc.context.obj([]));
    const bytes = await doc.save({ useObjectStreams: true, updateFieldAppearances: false });
    const found = await discoverFormFields(bytes);
    expect(found).toMatchObject({ ok: false, code: 'xfa' });
  });

  it('blocks signatures and nonstandard page units', async () => {
    const { PDFName, PDFNumber } = await import('pdf-lib');
    const source = await PDFDocument.load(await buildFixture());
    source.getPage(0).node.set(PDFName.of('UserUnit'), PDFNumber.of(2));
    expect(await discoverFormFields(await source.save({ useObjectStreams: true }))).toMatchObject({ ok: false, code: 'user_unit' });
    source.getPage(0).node.delete(PDFName.of('UserUnit'));
    source.context.register(source.context.obj({ Type: 'Sig', ByteRange: [0, 1, 2, 3] }));
    expect(await discoverFormFields(await source.save({ useObjectStreams: true }))).toMatchObject({ ok: false, code: 'signed' });
  });

  it('rejects unsupported fields for editable and flattened exports', async () => {
    const doc = await PDFDocument.load(await buildFixture());
    const password = doc.getForm().createTextField('password');
    password.enablePassword();
    password.addToPage(doc.getPage(0), { x: 10, y: 10, width: 50, height: 15 });
    const bytes = await doc.save({ useObjectStreams: true });
    expect(await discoverFormFields(bytes)).toMatchObject({ ok: true, unsupportedCount: 1 });
    await expect(applyFormFill(bytes, { changes: [], flatten: false, requireComplete: false })).rejects.toThrow(/Password/);
  });

  it('does not allow changes to readonly fields or whitespace-only required fields before flattening', async () => {
    const doc = await PDFDocument.load(await buildFixture());
    doc.getForm().getTextField('name').enableReadOnly();
    const bytes = await doc.save();
    await expect(applyFormFill(bytes, { changes: [{ name: 'name', type: 'text', value: 'Changed' }], flatten: false, requireComplete: false })).rejects.toThrow(/Read-only/);
    await expect(applyFormFill(bytes, { changes: [{ name: 'required_text', type: 'text', value: '  ' }], flatten: true, requireComplete: true })).rejects.toThrow(/Required supported fields/);
  });

  it('keeps the original bytes intact and verifies changed and unchanged fields in the copy', async () => {
    const bytes = await buildFixture();
    const original = bytes.slice();
    const result = await applyFormFill(bytes, { changes: [{ name: 'required_text', type: 'text', value: 'Done' }, { name: 'tags', type: 'option_list', value: ['one', 'two'] }], flatten: false, requireComplete: true });
    expect(bytes).toEqual(original);
    const reopened = await PDFDocument.load(result.bytes);
    expect(reopened.getForm().getTextField('name').getText()).toBe('Alpha');
    expect(reopened.getForm().getTextField('required_text').getText()).toBe('Done');
    expect(reopened.getForm().getOptionList('tags').getSelected()).toEqual(['one', 'two']);
  });
});
