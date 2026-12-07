import { drawingDataUrl, type Drawing } from './drawings';

/**
 * Turns an SVG picture (shapes, SmartArt, WordArt, charts, icons) into a PNG,
 * so it saves, backs up and exports to Word and PDF like any other picture.
 * Drawn at twice the size so it stays sharp when zoomed or printed.
 */
export async function svgToPng(svgDataUrl: string, width: number, height: number, scale = 2): Promise<string> {
  const img = new Image();
  img.src = svgDataUrl;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw pictures.');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}


/** A shape, SmartArt, WordArt or chart as a PNG at the given size. */
export const drawingPng = (d: Drawing, width: number, height: number) => svgToPng(drawingDataUrl(d, width, height), width, height);
