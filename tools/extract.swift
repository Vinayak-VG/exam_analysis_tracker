// Reads a ForumIAS-style test PDF and prints JSON.
//   extract booklet <pdf>    -> positioned text lines with bold runs
//   extract scorecard <pdf>  -> OCR of each page (scorecards are images)
//   extract pages <pdf>      -> number of pages
//   extract crop <pdf> <page> <x0> <y0> <x1> <y1> <out.jpg>  -> picture; coordinates are 0-1 from the top left
import Foundation
import PDFKit
import Vision
import AppKit

func emit(_ o: Any) { FileHandle.standardOutput.write(try! JSONSerialization.data(withJSONObject: o)) }
let args = CommandLine.arguments
guard args.count >= 3, let doc = PDFDocument(url: URL(fileURLWithPath: args[2])) else { fputs("cannot open PDF\n", stderr); exit(1) }

if args[1] == "pages" {
  print(doc.pageCount)
} else if args[1] == "crop" {
  let n = args[4...7].map { Double($0)! }
  let cg = doc.page(at: Int(args[3])!)!.thumbnail(of: NSSize(width: 1800, height: 1800), for: .mediaBox).cgImage(forProposedRect: nil, context: nil, hints: nil)!
  let w = Double(cg.width), h = Double(cg.height)
  let part = cg.cropping(to: CGRect(x: n[0] * w, y: n[1] * h, width: (n[2] - n[0]) * w, height: (n[3] - n[1]) * h))!
  try! NSBitmapImageRep(cgImage: part).representation(using: .jpeg, properties: [.compressionFactor: 0.8])!.write(to: URL(fileURLWithPath: args[8]))
} else if args[1] == "booklet" {
  var pages: [Any] = []
  var fonts = Set<String>()
  for i in 0..<doc.pageCount {
    let p = doc.page(at: i)!
    let H = p.bounds(for: .mediaBox).height
    var chars: [(c: String, r: CGRect, b: Bool)] = []
    if let s = p.attributedString {
      let ns = s.string as NSString
      // characterBounds(at:) miscounts line breaks, so ask for each character's selection instead
      for k in 0..<ns.length {
        let ch = ns.substring(with: NSRange(location: k, length: 1))
        if ch == "\n" || ch == "\r" { continue }
        let f = s.attribute(.font, at: k, effectiveRange: nil) as? NSFont
        chars.append((ch, p.selection(for: NSRange(location: k, length: 1))?.bounds(for: p) ?? .zero, f?.fontName.lowercased().contains("bold") ?? false))
        if let n = f?.fontName { fonts.insert(n) }
      }
    }
    // group consecutive characters sharing a baseline into segments
    var segs: [[String: Any]] = []; var cur: [(c: String, r: CGRect, b: Bool)] = []
    func flush() {
      if cur.contains(where: { $0.c.trimmingCharacters(in: .whitespaces) != "" }) {
        var runs: [[Any]] = []
        for x in cur { if let l = runs.last, (l[1] as! Bool) == x.b { runs[runs.count-1][0] = (l[0] as! String) + x.c } else { runs.append([x.c, x.b]) } }
        let vis = cur.filter { $0.r.width > 0 && $0.c != " " }
        let x0 = vis.map { $0.r.minX }.min() ?? 0, x1 = vis.map { $0.r.maxX }.max() ?? 0
        let y = vis.map { H - $0.r.midY }.reduce(0, +) / CGFloat(max(vis.count, 1))
        segs.append(["x0": Double(x0), "x1": Double(x1), "y": Double(y), "h": Double(vis.map { $0.r.height }.max() ?? 0), "runs": runs])
      }
      cur = []
    }
    var lastR: CGRect? = nil
    for x in chars {
      if x.c != " ", x.r.width > 0 {
        if let l = lastR, abs(l.midY - x.r.midY) > 6 || x.r.minX < l.minX - 3 || x.r.minX - l.maxX > 14 { flush() }
        lastR = x.r
      }
      cur.append(x)
    }
    flush()
    var images = 0
    if let res = p.pageRef?.dictionary { var r: CGPDFDictionaryRef?; var xo: CGPDFDictionaryRef?
      if CGPDFDictionaryGetDictionary(res, "Resources", &r), let r = r, CGPDFDictionaryGetDictionary(r, "XObject", &xo), let xo = xo {
        CGPDFDictionaryApplyBlock(xo, { _, o, _ in var st: CGPDFStreamRef?
          if CGPDFObjectGetValue(o, .stream, &st), let st = st, let d = CGPDFStreamGetDictionary(st) { var n: UnsafePointer<CChar>?
            if CGPDFDictionaryGetName(d, "Subtype", &n), let n = n, String(cString: n) == "Image" { images += 1 } }
          return true }, nil) } }
    pages.append(["h": Double(H), "segs": segs, "images": images])
  }
  if ProcessInfo.processInfo.environment["DEBUG_FONTS"] != nil { fputs("FONTS \(fonts)\n", stderr) }
  emit(pages)
} else {
  var pages: [Any] = []
  for i in 0..<doc.pageCount {
    let img = doc.page(at: i)!.thumbnail(of: NSSize(width: 3000, height: 3000), for: .mediaBox)
    let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil)!
    let rq = VNRecognizeTextRequest(); rq.recognitionLevel = .accurate; rq.usesLanguageCorrection = false
    // Vision occasionally fails while its model loads; retry before giving up
    var ok = false
    for _ in 0..<4 where !ok { ok = (try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([rq])) != nil; if !ok { sleep(2) } }
    if !ok { fputs("text recognition failed on page \(i + 1)\n", stderr); exit(2) }
    pages.append((rq.results ?? []).map { ["t": $0.topCandidates(1)[0].string, "x": Double($0.boundingBox.minX), "y": Double(1 - $0.boundingBox.midY)] })
  }
  emit(pages)
}
