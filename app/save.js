// The work as a PDF: where a long paper is divided into A4 pages, and the file itself. app.js draws the pages.
const Save = (() => {
  "use strict";
  const PAGE = [595.276, 841.89];

  // Divides a strip of the height "total" into pages: [[y0, y1], ...]. first, next: the room on the first page and on the others.
  // blocks: [[y0, y1], ...], what must stay in one piece, for example a line of text. Something higher than half a page can be cut.
  function cuts(total, first, next, blocks) {
    const out = [];
    for (let y = 0; y < total - 1;) {
      const room = out.length ? next : first;
      let at = Math.min(total, y + room);
      if (at < total) for (;;) {
        const up = Math.min(...blocks.filter(b => b[0] < at - 0.01 && b[1] > at + 0.01 && b[1] - b[0] < room).map(b => b[0]));
        if (up === Infinity) break;
        if (up <= y + room * 0.4) { at = y + room; break; }
        at = up;
      }
      out.push([y, at]);
      y = at;
    }
    return out;
  }

  const bytes = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255);
  const text16 = s => "<FEFF" + [...String(s)].flatMap(c => { const p = c.codePointAt(0); return p > 65535 ? [0xd800 + ((p - 65536) >> 10), 0xdc00 + ((p - 65536) & 1023)] : [p]; }).map(n => n.toString(16).padStart(4, "0").toUpperCase()).join("") + ">";
  async function pdf(pages, title, language = "") {     // pages: [{ blob (a JPEG), w, h (pixels), marks: [name of a bookmark] }]
    const parts = [], at = [];
    let size = 0;
    const put = x => { const b = typeof x === "string" ? bytes(x) : x; parts.push(b); size += b.length; };
    const object = (n, ...body) => { at[n] = size; put(`${n} 0 obj\n`); body.forEach(put); put("\nendobj\n"); };
    const stream = (dict, data) => [`<<${dict}/Length ${data.length}>>\nstream\n`, data, "\nendstream"];
    const first = 5, P = i => first + 3 * i, names = pages.flatMap((p, i) => (p.marks || []).map(name => ({ name, i }))), B = i => first + 3 * pages.length + i;
    put("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
    object(1, `<</Type/Catalog/Pages 2 0 R/Outlines 4 0 R/PageMode/UseOutlines${language ? `/Lang${text16(language)}` : ""}/ViewerPreferences<</DisplayDocTitle true>>>>`);
    object(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => P(i) + " 0 R").join(" ")}]>>`);
    object(3, `<</Title${text16(title)}>>`);
    object(4, `<</Type/Outlines/Count ${names.length}${names.length ? `/First ${B(0)} 0 R/Last ${B(names.length - 1)} 0 R` : ""}>>`);
    for (const [i, p] of pages.entries()) {
      object(P(i), `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PAGE.join(" ")}]/Resources<</XObject<</I ${P(i) + 2} 0 R>>>>/Contents ${P(i) + 1} 0 R>>`);
      object(P(i) + 1, ...stream("", bytes(`q ${PAGE[0]} 0 0 ${PAGE[1]} 0 0 cm /I Do Q`)));
      object(P(i) + 2, ...stream(`/Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode`, new Uint8Array(await p.blob.arrayBuffer())));
    }
    names.forEach((x, i) => object(B(i), `<</Title${text16(x.name)}/Parent 4 0 R/Dest[${P(x.i)} 0 R/Fit]${i ? `/Prev ${B(i - 1)} 0 R` : ""}${i < names.length - 1 ? `/Next ${B(i + 1)} 0 R` : ""}>>`));
    const end = size;
    put(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map(n => String(n).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<</Size ${at.length}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${end}\n%%EOF\n`);
    return new Blob(parts, { type: "application/pdf" });
  }
  return { PAGE, cuts, pdf };
})();
if (typeof module !== "undefined") module.exports = Save;
