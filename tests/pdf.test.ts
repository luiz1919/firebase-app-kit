import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PdfDocument, jpegInfo, pdfTextWidth, wrapPdfText } from '../src/utils/index.ts'

const text = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1')

test('pdfTextWidth uses the Helvetica widths and bold is wider', () => {
  assert.equal(pdfTextWidth('Mi', 10), 10.55)
  assert.equal(pdfTextWidth('á', 10), pdfTextWidth('a', 10))
  assert.ok(pdfTextWidth('Total', 10, true) > pdfTextWidth('Total', 10))
})

test('wrapPdfText fits lines in the width, keeps line breaks and splits long words', () => {
  const lines = wrapPdfText('uno dos tres cuatro cinco seis', 10, 60)
  assert.ok(lines.length > 1)
  assert.equal(lines.join(' '), 'uno dos tres cuatro cinco seis')
  for (const line of lines) assert.ok(pdfTextWidth(line, 10) <= 60)
  assert.deepEqual(wrapPdfText('a\nb\r\nc', 10, 100), ['a', 'b', 'c'])
  assert.deepEqual(wrapPdfText('', 10, 100), [''])
  const long = wrapPdfText('x'.repeat(100), 10, 50)
  assert.equal(long.join(''), 'x'.repeat(100))
  for (const line of long) assert.ok(pdfTextWidth(line, 10) <= 50)
})

test('PdfDocument writes a valid PDF: object offsets, stream lengths and metadata', () => {
  const doc = new PdfDocument()
  doc.line('Informe (2026) \\ prueba', 12, 20, { bold: true })
  doc.right('1.234,56 €', doc.rightEdge, 10)
  doc.rule(8)
  doc.footer('Mi App')
  const pdf = text(doc.toBytes({ title: 'Informe 2026', producer: 'Mi App' }))

  assert.ok(pdf.startsWith('%PDF-1.4\n'))
  assert.ok(pdf.endsWith('%%EOF\n'))
  // Parentheses and backslashes escaped; € as WinAnsi 0x80.
  assert.ok(pdf.includes('(Informe \\(2026\\) \\\\ prueba) Tj'))
  assert.ok(pdf.includes('(1.234,56 \u0080) Tj'))
  assert.ok(pdf.includes('(Página 1 de 1) Tj'))
  assert.ok(pdf.includes('<< /Title (Informe 2026) /Producer (Mi App) >>'))

  const startxref = Number(pdf.match(/startxref\n(\d+)\n/)![1])
  assert.ok(pdf.startsWith('xref\n', startxref))
  const entries = [...pdf.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gm)].map((match) => Number(match[1]))
  entries.forEach((offset, index) => assert.ok(pdf.startsWith(`${index + 1} 0 obj\n`, offset), `object ${index + 1}`))
  for (const match of pdf.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) {
    const start = match.index + match[0].length
    assert.ok(pdf.startsWith('\nendstream', start + Number(match[1])))
  }
})

test('PdfDocument starts new pages and numbers them in the footer', () => {
  const doc = new PdfDocument()
  for (let index = 0; index < 60; index += 1) doc.line(`Línea ${index}`, 10, 14)
  assert.equal(doc.pageCount, 2)
  assert.ok(doc.y >= doc.margin + doc.footerSpace)
  doc.ensure(doc.pageContentHeight)
  assert.equal(doc.pageCount, 3)
  doc.footer('Mi App', (page, total) => `${page}/${total}`)
  const pdf = text(doc.toBytes({ title: 'Prueba' }))
  assert.ok(pdf.includes('/Count 3'))
  assert.ok(pdf.includes('(2/3) Tj'))
  assert.ok(pdf.includes('<< /Title (Prueba) >>'))
})

/** The headers of a JPEG (APP0, frame, scan) around two bytes of image data: enough for jpegInfo and to be embedded. */
function fakeJpeg(width: number, height: number, components = 3, frame = 0xc0): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46,
    0xff, frame, 0x00, 8 + 3 * components, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, components, ...Array(3 * components).fill(1),
    0xff, 0xda, 0x00, 0x02, 0x80, 0xfe, 0xff, 0xd9,
  ])
}

test('jpegInfo reads baseline and progressive JPEGs, gray or colour, and nothing else', () => {
  assert.deepEqual(jpegInfo(fakeJpeg(320, 200)), { width: 320, height: 200, components: 3 })
  assert.deepEqual(jpegInfo(fakeJpeg(64, 1000, 1, 0xc2)), { width: 64, height: 1000, components: 1 })
  assert.equal(jpegInfo(fakeJpeg(10, 10, 4)), null) // CMYK
  assert.equal(jpegInfo(fakeJpeg(10, 10, 3, 0xc3)), null) // lossless
  assert.equal(jpegInfo(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])), null) // PNG
  assert.equal(jpegInfo(fakeJpeg(10, 10).subarray(0, 12)), null)
  assert.equal(jpegInfo(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02])), null) // data before any frame
})

test('PdfDocument embeds each JPEG once, as it is, on the pages that draw it', () => {
  const photo = fakeJpeg(160, 120)
  const doc = new PdfDocument()
  assert.equal(doc.image(photo, doc.margin, doc.y - 36, 48, 36), true)
  assert.equal(doc.image(photo, 200, 300, 48, 36), true)
  assert.equal(doc.image(new Uint8Array([1, 2, 3]), 0, 0, 10, 10), false)
  doc.box(doc.margin, 100, 36, 36)
  doc.line('Primera página', 10, 14)
  doc.ensure(doc.pageContentHeight)
  doc.line('Segunda página', 10, 14)
  doc.image(photo, doc.margin, doc.y - 40, 40, 30)
  doc.footer('Mi App')
  const pdf = text(doc.toBytes({ title: 'Fotos' }))

  assert.equal(pdf.match(/\/Subtype \/Image/g)?.length, 1)
  assert.ok(pdf.includes(`/Width 160 /Height 120 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${photo.length} >>`))
  assert.ok(pdf.includes(`stream\n${Buffer.from(photo).toString('latin1')}\nendstream`))
  assert.ok(pdf.includes('q 48.00 0 0 36.00 50.00 755.89 cm /Im0 Do Q'))
  assert.ok(pdf.includes('0.93 g 50.00 100.00 36.00 36.00 re f'))
  // Both pages use it, each naming it in its resources.
  const imageId = Number(pdf.match(/(\d+) 0 obj\n<< \/Type \/XObject/)![1])
  assert.equal(pdf.split(`/XObject << /Im0 ${imageId} 0 R >>`).length - 1, 2)

  const startxref = Number(pdf.match(/startxref\n(\d+)\n/)![1])
  const entries = [...pdf.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gm)].map((match) => Number(match[1]))
  entries.forEach((offset, index) => assert.ok(pdf.startsWith(`${index + 1} 0 obj\n`, offset), `object ${index + 1}`))
})

test('a PDF without pictures is written as before', () => {
  const doc = new PdfDocument()
  doc.line('Hola', 10, 14)
  const pdf = text(doc.toBytes({ title: 'Texto' }))
  assert.ok(!pdf.includes('/XObject'))
  assert.ok(pdf.includes('/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >>'))
})
