// PDF 1.4 documents with no dependencies: the standard Helvetica fonts (no need to embed them) and
// WinAnsi encoding (accents, ñ and €). Enough for simple A4 reports: lines of text, right-aligned
// values, horizontal rules, gray boxes, JPEG pictures (embedded as they are: PDF readers decode
// JPEG themselves), automatic page breaks and a footer on every page.
const A4_WIDTH = 595.28; // points
const A4_HEIGHT = 841.89;
/** Footer baseline, in points from the bottom edge. */
const FOOTER_Y = 30;
// Helvetica widths in thousandths of the font size, for line wrapping and right alignment.
const WIDTH_GROUPS = [
    ["'", 191],
    ['ijl', 222],
    [' !,./:;I[]\\ft·', 278],
    ['()-r¡', 333],
    ['"', 355],
    ['º', 365],
    ['•', 350],
    ['ª', 370],
    ['*', 389],
    ['Jcksvxyz', 500],
    ['0123456789#$?_abdeghnopquL€«»', 556],
    ['+<=>', 584],
    ['FTZ¿', 611],
    ['&ABEKPSVXY', 667],
    ['CDHNRUw', 722],
    ['GOQ', 778],
    ['Mm', 833],
    ['%', 889],
    ['W', 944],
    ['@', 1015],
];
const WIDTHS = new Map(WIDTH_GROUPS.flatMap(([chars, width]) => [...chars].map((char) => [char, width])));
// Bold is slightly wider: a safety margin is used instead of a second table.
const BOLD_FACTOR = 1.1;
/** Approximate width of a text in Helvetica, in points. */
export function pdfTextWidth(text, size, bold = false) {
    let units = 0;
    for (const char of text)
        units += WIDTHS.get(char.normalize('NFD')[0]) ?? 556;
    return ((units * size) / 1000) * (bold ? BOLD_FACTOR : 1);
}
// Characters outside Latin-1 that do exist in WinAnsi.
const WIN_ANSI_EXTRA = {
    '€': 0x80,
    '…': 0x85,
    '•': 0x95,
    '‘': 0x91,
    '’': 0x92,
    '“': 0x93,
    '”': 0x94,
    '–': 0x96,
    '—': 0x97,
    '−': 0x2d,
};
/** Text in WinAnsi (one byte per character), escaped for a PDF string. */
function encodeText(text) {
    let out = '';
    for (const char of text) {
        const code = char.codePointAt(0) ?? 0x3f;
        let byte = 0x3f; // '?' for anything that cannot be represented
        if (code < 0x20 || code === 0x202f || code === 0x2009)
            byte = 0x20;
        else if (code < 0x80 || (code >= 0xa0 && code <= 0xff))
            byte = code;
        else if (WIN_ANSI_EXTRA[char] !== undefined)
            byte = WIN_ANSI_EXTRA[char];
        const encoded = String.fromCharCode(byte);
        out += encoded === '(' || encoded === ')' || encoded === '\\' ? `\\${encoded}` : encoded;
    }
    return out;
}
/** Splits a text into lines that fit in `maxWidth` points; keeps existing line breaks. */
export function wrapPdfText(text, size, maxWidth) {
    const lines = [];
    for (const paragraph of text.split(/\r?\n/)) {
        let line = '';
        for (const word of paragraph.split(/\s+/).filter(Boolean)) {
            const candidate = line ? `${line} ${word}` : word;
            if (pdfTextWidth(candidate, size) <= maxWidth) {
                line = candidate;
                continue;
            }
            if (line)
                lines.push(line);
            // A word longer than the line is split by characters.
            let rest = word;
            while (pdfTextWidth(rest, size) > maxWidth) {
                let cut = rest.length - 1;
                while (cut > 1 && pdfTextWidth(rest.slice(0, cut), size) > maxWidth)
                    cut -= 1;
                lines.push(rest.slice(0, cut));
                rest = rest.slice(cut);
            }
            line = rest;
        }
        lines.push(line);
    }
    return lines;
}
/**
 * Size and colours of a JPEG that a PDF can show as it is: baseline or progressive (what browsers
 * and cameras write), gray or colour. Null for anything else (CMYK, lossless, not a JPEG).
 */
export function jpegInfo(bytes) {
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8)
        return null;
    let offset = 2;
    while (offset + 4 <= bytes.length) {
        if (bytes[offset] !== 0xff)
            return null;
        const marker = bytes[offset + 1];
        // Fill bytes, and markers without a length.
        if (marker === 0xff) {
            offset += 1;
            continue;
        }
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
            offset += 2;
            continue;
        }
        // Baseline, extended or progressive frame header: precision, height, width, components.
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
            if (offset + 9 >= bytes.length)
                return null;
            const height = (bytes[offset + 5] << 8) | bytes[offset + 6];
            const width = (bytes[offset + 7] << 8) | bytes[offset + 8];
            const components = bytes[offset + 9];
            return width > 0 && height > 0 && (components === 1 || components === 3) ? { width, height, components } : null;
        }
        // Another kind of frame (lossless, arithmetic), or the image data before any frame header.
        if ((marker >= 0xc3 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) || marker === 0xda || marker === 0xd9)
            return null;
        offset += 2 + ((bytes[offset + 2] << 8) | bytes[offset + 3]);
    }
    return null;
}
/** Bytes as a string of one character each (what the file is written as). */
function binaryString(bytes) {
    let out = '';
    for (let start = 0; start < bytes.length; start += 0x8000)
        out += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
    return out;
}
function textOp(value, x, y, size, { bold, gray } = {}) {
    const color = gray ? '0.4 g' : '0 g';
    return `${color} BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${encodeText(value)}) Tj ET`;
}
/**
 * An A4 document written top to bottom with a vertical cursor: each line moves the cursor down by
 * its `gap` and is written at that height, starting a new page when it does not fit.
 */
export class PdfDocument {
    width = A4_WIDTH;
    height = A4_HEIGHT;
    margin;
    footerSpace;
    /** Current cursor height, in points from the bottom edge. */
    y = 0;
    pages = [];
    ops = [];
    /** Each JPEG once, however many times it is drawn: its name in the pages (Im0, Im1...). */
    images = new Map();
    /** Names of the JPEGs drawn on each page. */
    pageImages = [];
    constructor({ margin = 50, footerSpace = 40 } = {}) {
        this.margin = margin;
        this.footerSpace = footerSpace;
        this.addPage();
    }
    /** Width between the left and right margins. */
    get contentWidth() {
        return this.width - 2 * this.margin;
    }
    /** Right margin position: the default edge for right-aligned text. */
    get rightEdge() {
        return this.width - this.margin;
    }
    /** Tallest block that fits on one page. */
    get pageContentHeight() {
        return this.height - 2 * this.margin - this.footerSpace;
    }
    get pageCount() {
        return this.pages.length;
    }
    addPage() {
        this.ops = [];
        this.pages.push(this.ops);
        this.pageImages.push(new Set());
        this.y = this.height - this.margin;
    }
    /** Starts a new page if `height` more points do not fit on this one. */
    ensure(height) {
        if (this.y - height < this.margin + this.footerSpace)
            this.addPage();
    }
    /** Moves the cursor down `gap` points and writes a line there. */
    line(value, size, gap, style = {}) {
        this.ensure(gap);
        this.y -= gap;
        this.ops.push(textOp(value, this.margin + (style.indent ?? 0), this.y, size, style));
    }
    /** Writes right-aligned at `rightX`, at the same height as the last line. */
    right(value, rightX, size, style = {}) {
        this.ops.push(textOp(value, rightX - pdfTextWidth(value, size, style.bold), this.y, size, style));
    }
    /** Moves the cursor down `gap` points and draws a light gray line across the page there. */
    rule(gap) {
        this.ensure(gap);
        this.y -= gap;
        const y = this.y.toFixed(2);
        this.ops.push(`0.8 G 0.5 w ${this.margin} ${y} m ${this.width - this.margin} ${y} l S`);
    }
    /**
     * Draws a JPEG stretched into the box whose bottom-left corner is (`x`, `y`), in points (the cursor
     * does not move: use `y` and `ensure` to place it beside the lines). The same bytes drawn again
     * are stored once. Returns false, drawing nothing, if `jpegInfo` cannot read them.
     */
    image(jpeg, x, y, width, height) {
        let image = this.images.get(jpeg);
        if (!image) {
            const info = jpegInfo(jpeg);
            if (!info)
                return false;
            image = { name: `Im${this.images.size}`, info };
            this.images.set(jpeg, image);
        }
        this.pageImages[this.pageImages.length - 1].add(image.name);
        this.ops.push(`q ${width.toFixed(2)} 0 0 ${height.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /${image.name} Do Q`);
        return true;
    }
    /** Fills a box whose bottom-left corner is (`x`, `y`) with a gray (0 black, 1 white), e.g. where a picture is missing. */
    box(x, y, width, height, gray = 0.93) {
        this.ops.push(`${gray} g ${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re f`);
    }
    /**
     * Writes a footer on every page: `left` on the left and, on the right, the page number
     * ("Página 1 de 3" unless `right` says otherwise). Call it once, after all the content.
     */
    footer(left, right = (page, total) => `Página ${page} de ${total}`, size = 8) {
        const total = this.pages.length;
        this.pages.forEach((ops, index) => {
            const label = right(index + 1, total);
            ops.push(textOp(left, this.margin, FOOTER_Y, size, { gray: true }));
            ops.push(textOp(label, this.rightEdge - pdfTextWidth(label, size), FOOTER_Y, size, { gray: true }));
        });
    }
    /** The finished PDF file. */
    toBytes({ title, producer }) {
        const objects = [];
        const pageId = (index) => 5 + index * 2;
        objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
        objects[2] = `<< /Type /Pages /Kids [${this.pages.map((_, index) => `${pageId(index)} 0 R`).join(' ')}] /Count ${this.pages.length} >>`;
        objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
        objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
        // The JPEGs after the pages, each in its own object, as they are (DCTDecode).
        const imageIds = new Map();
        for (const [bytes, { name, info }] of this.images) {
            const id = 5 + this.pages.length * 2 + imageIds.size;
            imageIds.set(name, id);
            objects[id] =
                `<< /Type /XObject /Subtype /Image /Width ${info.width} /Height ${info.height} ` +
                    `/ColorSpace /${info.components === 1 ? 'DeviceGray' : 'DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\n` +
                    `stream\n${binaryString(bytes)}\nendstream`;
        }
        this.pages.forEach((ops, index) => {
            const content = ops.join('\n');
            const names = [...this.pageImages[index]];
            const xObjects = names.length ? ` /XObject << ${names.map((name) => `/${name} ${imageIds.get(name)} 0 R`).join(' ')} >>` : '';
            objects[pageId(index)] =
                `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.width} ${this.height}] ` +
                    `/Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xObjects} >> /Contents ${pageId(index) + 1} 0 R >>`;
            objects[pageId(index) + 1] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
        });
        const infoId = objects.length;
        objects[infoId] = `<< /Title (${encodeText(title)})${producer ? ` /Producer (${encodeText(producer)})` : ''} >>`;
        // Everything is one byte per character (text in WinAnsi, JPEGs as they are), so the string length is the byte offset.
        let out = '%PDF-1.4\n%âãÏÓ\n';
        const offsets = [];
        for (let id = 1; id < objects.length; id += 1) {
            offsets[id] = out.length;
            out += `${id} 0 obj\n${objects[id]}\nendobj\n`;
        }
        const xrefOffset = out.length;
        out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
        for (let id = 1; id < objects.length; id += 1)
            out += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
        out += `trailer\n<< /Size ${objects.length} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
        return Uint8Array.from(out, (char) => char.charCodeAt(0));
    }
}
