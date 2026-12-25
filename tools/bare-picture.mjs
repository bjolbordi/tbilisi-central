// Pictures keep every pixel; only the notes stored beside them (EXIF, XMP, IPTC, comments) go.
export function barePicture(name, b) {
  // What a file is, by its first bytes: some logos carry the wrong ending.
  const kindOf = b.readUInt16BE(0) === 0xffd8 ? 'jpg' : b.toString('latin1', 1, 4) === 'PNG' ? 'png' : b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : '';
  if (/\.(jpe?g|png|webp)$/i.test(name) && !kindOf) throw new Error(`${name}: not a picture this script knows`);
  if (kindOf === 'jpg') {
    const parts = [b.subarray(0, 2)]; let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) throw new Error(`${name}: not a JPEG this script can read`);
      const kind = b[i + 1];
      if (kind === 0xda) { parts.push(b.subarray(i)); break; }
      const end = i + 2 + b.readUInt16BE(i + 2);
      const seg = b.subarray(i, end);
      if (kind === 0xe1 && seg.subarray(4, 8).toString('latin1') === 'Exif') {
        const t = seg.subarray(10), le = t.toString('latin1', 0, 2) === 'II', u16 = (o) => (le ? t.readUInt16LE(o) : t.readUInt16BE(o)), at = le ? t.readUInt32LE(4) : t.readUInt32BE(4);
        for (let n = 0; n < u16(at); n += 1) if (u16(at + 2 + n * 12) === 0x112 && u16(at + 10 + n * 12) > 1) throw new Error(`${name}: turned by its EXIF note; save it upright first`);
      }
      const profile = kind === 0xe2 && seg.subarray(4, 15).toString('latin1') === 'ICC_PROFILE';
      if (!((kind >= 0xe1 && kind <= 0xed) || kind === 0xef || kind === 0xfe) || profile) parts.push(seg);
      i = end;
    }
    return Buffer.concat(parts);
  }
  if (kindOf === 'webp') {
    const parts = []; let i = 12;
    while (i + 8 <= b.length) {
      const id = b.toString('latin1', i, i + 4), end = i + 8 + b.readUInt32LE(i + 4), chunk = Buffer.from(b.subarray(i, end + (end % 2)));
      if (id === 'VP8X') chunk[8] &= ~0x0c;
      if (id !== 'EXIF' && id !== 'XMP ') parts.push(chunk);
      i = end + (end % 2);
    }
    const body = Buffer.concat(parts), head = Buffer.from(b.subarray(0, 12)); head.writeUInt32LE(body.length + 4, 4);
    return Buffer.concat([head, body]);
  }
  if (kindOf === 'png') {
    const parts = [b.subarray(0, 8)]; let i = 8;
    while (i < b.length) { const end = i + 12 + b.readUInt32BE(i); if (!['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME'].includes(b.toString('latin1', i + 4, i + 8))) parts.push(b.subarray(i, end)); i = end; }
    return Buffer.concat(parts);
  }
  return b;
}
