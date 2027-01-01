/** The characters that a TrueType font can draw, from its character map. */
export function charactersOf(font: Uint8Array): Set<number> {
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength);
  const u16 = (at: number) => view.getUint16(at);
  const u32 = (at: number) => view.getUint32(at);
  const tables = Array.from({ length: u16(4) }, (_, i) => 12 + i * 16);
  const record = tables.find((at) => u32(at) === 0x636d6170); // "cmap"
  if (record === undefined) throw new Error("the font has no character map.");
  const cmap = u32(record + 8);
  const found = new Set<number>();
  for (let i = 0; i < u16(cmap + 2); i++) {
    const table = cmap + u32(cmap + 8 + i * 8);
    const format = u16(table);
    // 4 holds the characters up to U+FFFF, and 12 those beyond it too.
    if (format === 4) {
      const size = u16(table + 6);
      for (let s = 0; s < size; s += 2) {
        const end = u16(table + 14 + s);
        const start = u16(table + 16 + size + s);
        for (let code = start; code <= end && code !== 0xffff; code++)
          found.add(code);
      }
    } else if (format === 12) {
      for (let g = 0; g < u32(table + 12); g++) {
        const at = table + 16 + g * 12;
        for (let code = u32(at); code <= u32(at + 4); code++) found.add(code);
      }
    }
  }
  return found;
}
