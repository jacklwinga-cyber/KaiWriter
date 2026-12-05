/** Load a font file chosen by the user (for this session) and return its CSS font-family. */
export async function loadFontFile(file: File): Promise<string> {
  const name = file.name.replace(/\.[^.]+$/, '').replace(/["\\]/g, '').slice(0, 60) || 'Custom font';
  const face = new FontFace(name, await file.arrayBuffer());
  await face.load();
  document.fonts.add(face);
  return `"${name}", sans-serif`;
}
