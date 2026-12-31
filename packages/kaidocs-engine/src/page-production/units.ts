/** Unit conversion for page-production geometry (PDF points are 1/72 inch). */

export type LengthUnit = "pt" | "mm" | "in";

const MM_PER_INCH = 25.4;
const PT_PER_INCH = 72;

export function toPoints(value: number, unit: LengthUnit): number {
  if (!Number.isFinite(value)) throw new Error("Length must be a finite number.");
  switch (unit) {
    case "pt":
      return value;
    case "in":
      return value * PT_PER_INCH;
    case "mm":
      return (value / MM_PER_INCH) * PT_PER_INCH;
    default:
      throw new Error("Unsupported unit.");
  }
}

export function fromPoints(points: number, unit: LengthUnit): number {
  if (!Number.isFinite(points)) throw new Error("Length must be a finite number.");
  switch (unit) {
    case "pt":
      return points;
    case "in":
      return points / PT_PER_INCH;
    case "mm":
      return (points / PT_PER_INCH) * MM_PER_INCH;
    default:
      throw new Error("Unsupported unit.");
  }
}

export type PageSizePreset = "a4" | "a3" | "a5" | "letter" | "legal" | "custom";

/** Portrait width × height in points. */
export const PAGE_SIZE_PRESETS: Record<
  Exclude<PageSizePreset, "custom">,
  { width: number; height: number }
> = {
  a4: { width: 595.28, height: 841.89 },
  a3: { width: 841.89, height: 1190.55 },
  a5: { width: 419.53, height: 595.28 },
  letter: { width: 612, height: 792 },
  legal: { width: 612, height: 1008 },
};

export function resolvePageSize(
  preset: PageSizePreset,
  orientation: "portrait" | "landscape",
  custom?: { widthPt: number; heightPt: number },
): { width: number; height: number } {
  let width: number;
  let height: number;
  if (preset === "custom") {
    if (!custom || !Number.isFinite(custom.widthPt) || !Number.isFinite(custom.heightPt)) {
      throw new Error("Custom page size requires finite width and height in points.");
    }
    width = custom.widthPt;
    height = custom.heightPt;
  } else {
    ({ width, height } = PAGE_SIZE_PRESETS[preset]);
  }
  if (orientation === "landscape" && width < height) {
    return { width: height, height: width };
  }
  if (orientation === "portrait" && width > height) {
    return { width: height, height: width };
  }
  return { width, height };
}
