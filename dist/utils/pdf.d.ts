export interface PdfTextStyle {
    bold?: boolean;
    gray?: boolean;
    /** Indent in points from the left margin. */
    indent?: number;
}
export interface PdfDocumentOptions {
    /** Margin on every side, in points (default 50). */
    margin?: number;
    /** Space kept free above the bottom margin for the footer, in points (default 40). */
    footerSpace?: number;
}
export interface PdfInfo {
    title: string;
    /** App that generated the file (PDF metadata). */
    producer?: string;
}
/** Approximate width of a text in Helvetica, in points. */
export declare function pdfTextWidth(text: string, size: number, bold?: boolean): number;
/** Splits a text into lines that fit in `maxWidth` points; keeps existing line breaks. */
export declare function wrapPdfText(text: string, size: number, maxWidth: number): string[];
/** What a PDF needs to know of a JPEG to show it, read from its frame header. */
export interface JpegInfo {
    width: number;
    height: number;
    /** 1 gray, 3 colour (YCbCr/RGB). */
    components: 1 | 3;
}
/**
 * Size and colours of a JPEG that a PDF can show as it is: baseline or progressive (what browsers
 * and cameras write), gray or colour. Null for anything else (CMYK, lossless, not a JPEG).
 */
export declare function jpegInfo(bytes: Uint8Array): JpegInfo | null;
/**
 * An A4 document written top to bottom with a vertical cursor: each line moves the cursor down by
 * its `gap` and is written at that height, starting a new page when it does not fit.
 */
export declare class PdfDocument {
    readonly width = 595.28;
    readonly height = 841.89;
    readonly margin: number;
    readonly footerSpace: number;
    /** Current cursor height, in points from the bottom edge. */
    y: number;
    private readonly pages;
    private ops;
    /** Each JPEG once, however many times it is drawn: its name in the pages (Im0, Im1...). */
    private readonly images;
    /** Names of the JPEGs drawn on each page. */
    private readonly pageImages;
    constructor({ margin, footerSpace }?: PdfDocumentOptions);
    /** Width between the left and right margins. */
    get contentWidth(): number;
    /** Right margin position: the default edge for right-aligned text. */
    get rightEdge(): number;
    /** Tallest block that fits on one page. */
    get pageContentHeight(): number;
    get pageCount(): number;
    private addPage;
    /** Starts a new page if `height` more points do not fit on this one. */
    ensure(height: number): void;
    /** Moves the cursor down `gap` points and writes a line there. */
    line(value: string, size: number, gap: number, style?: PdfTextStyle): void;
    /** Writes right-aligned at `rightX`, at the same height as the last line. */
    right(value: string, rightX: number, size: number, style?: PdfTextStyle): void;
    /** Moves the cursor down `gap` points and draws a light gray line across the page there. */
    rule(gap: number): void;
    /**
     * Draws a JPEG stretched into the box whose bottom-left corner is (`x`, `y`), in points (the cursor
     * does not move: use `y` and `ensure` to place it beside the lines). The same bytes drawn again
     * are stored once. Returns false, drawing nothing, if `jpegInfo` cannot read them.
     */
    image(jpeg: Uint8Array, x: number, y: number, width: number, height: number): boolean;
    /** Fills a box whose bottom-left corner is (`x`, `y`) with a gray (0 black, 1 white), e.g. where a picture is missing. */
    box(x: number, y: number, width: number, height: number, gray?: number): void;
    /**
     * Writes a footer on every page: `left` on the left and, on the right, the page number
     * ("Página 1 de 3" unless `right` says otherwise). Call it once, after all the content.
     */
    footer(left: string, right?: (page: number, total: number) => string, size?: number): void;
    /** The finished PDF file. */
    toBytes({ title, producer }: PdfInfo): Uint8Array<ArrayBuffer>;
}
