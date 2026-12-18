// Draw a small, pixel-independent macOS utility icon at each Finder size.
import Foundation
import CoreGraphics
import ImageIO

let output = URL(fileURLWithPath: CommandLine.arguments[1])
let codes = ["icp4","ic11","icp5","ic12","ic07","ic13","ic08","ic14","ic09","ic10"]
var blocks = Data()
var next = 0
func block(_ type: String, _ payload: Data) -> Data {
    let size = withUnsafeBytes(of: UInt32(payload.count + 8).bigEndian) { Data($0) }
    return Data(type.utf8) + size + payload
}
let space = CGColorSpace(name: CGColorSpace.sRGB)!
func tint(_ hex: Int, _ alpha: CGFloat = 1) -> CGColor {
    CGColor(colorSpace: space, components: [CGFloat((hex >> 16) & 255)/255, CGFloat((hex >> 8) & 255)/255,
                                           CGFloat(hex & 255)/255, alpha])!
}
for pt in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let px = pt * scale
        let ctx = CGContext(data: nil, width: px, height: px, bitsPerComponent: 8, bytesPerRow: 0, space: space,
                            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        ctx.scaleBy(x: CGFloat(px)/1024, y: CGFloat(px)/1024)
        func rect(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ r: CGFloat) -> CGPath {
            CGPath(roundedRect: CGRect(x:x, y:y, width:w, height:h), cornerWidth:r, cornerHeight:r, transform:nil)
        }
        func paint(_ path: CGPath, _ color: CGColor) {
            ctx.setFillColor(color)
            ctx.addPath(path)
            ctx.fillPath()
        }
        let back = rect(100,100,824,824,190)
        ctx.saveGState()
        ctx.setShadow(offset: CGSize(width:0, height:-18), blur:32, color:tint(0x0a1c37, 0.27))
        paint(back, tint(0x237fdd))
        ctx.restoreGState()
        ctx.saveGState()
        ctx.addPath(back)
        ctx.clip()
        let colors = [tint(0x65baff), tint(0x3268d7), tint(0x182a84)]
        let gradient = CGGradient(colorsSpace: space, colors: colors as CFArray, locations:[0,0.55,1])!
        ctx.drawLinearGradient(gradient, start:CGPoint(x:380,y:930), end:CGPoint(x:650,y:100), options:[.drawsBeforeStartLocation,.drawsAfterEndLocation])
        ctx.restoreGState()
        // A page with two closing quotation marks.
        ctx.saveGState()
        ctx.setShadow(offset: CGSize(width:0, height:-16), blur:22, color:tint(0x0c194d, 0.36))
        paint(rect(239,194,546,636,80), tint(0xffffff))
        ctx.restoreGState()
        paint(rect(316,697,392,34,17), tint(0xa2c8ff))
        paint(rect(316,620,276,34,17), tint(0xa2c8ff))
        for x:CGFloat in [328,532] {
            let mark = CGMutablePath()
            mark.move(to: CGPoint(x:x+56,y:395))
            mark.addLine(to: CGPoint(x:x+8,y:299))
            mark.addLine(to: CGPoint(x:x+94,y:299))
            mark.addQuadCurve(to: CGPoint(x:x+154,y:448),control: CGPoint(x:x+154,y:379))
            mark.addLine(to: CGPoint(x:x+154,y:524))
            mark.addQuadCurve(to: CGPoint(x:x+134,y:544),control: CGPoint(x:x+154,y:544))
            mark.addLine(to: CGPoint(x:x+20,y:544))
            mark.addQuadCurve(to: CGPoint(x:x,y:524),control: CGPoint(x:x,y:544))
            mark.addLine(to: CGPoint(x:x,y:415))
            mark.addQuadCurve(to: CGPoint(x:x+20,y:395),control: CGPoint(x:x,y:395))
            mark.closeSubpath()
            paint(mark,tint(0x2255be))
        }
        let png = NSMutableData()
        let target = CGImageDestinationCreateWithData(png, "public.png" as CFString, 1,nil)!
        CGImageDestinationAddImage(target, ctx.makeImage()!, nil)
        precondition(CGImageDestinationFinalize(target))
        if CommandLine.arguments.count == 3 && scale == 1 && [16, 32, 128].contains(px) {
            let folder = URL(fileURLWithPath: CommandLine.arguments[2], isDirectory: true)
            try (png as Data).write(to: folder.appendingPathComponent("quotes-\(px).png"))
        }
        blocks += block(codes[next], png as Data)
        next += 1
    }
}
try block("icns", blocks).write(to: output)

// The toolbar is a transparent, single-color template, separate from the app icon.
if CommandLine.arguments.count == 3 {
    let folder = URL(fileURLWithPath: CommandLine.arguments[2], isDirectory: true)
    for size in [16, 32, 64, 128] {
        let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8,
                                bytesPerRow: 0, space: space,
                                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        let factor = CGFloat(size) / 32
        context.scaleBy(x: factor, y: factor)
        context.setFillColor(tint(0x5B6470))
        context.setStrokeColor(tint(0x5B6470))
        context.setLineCap(.round)
        context.setLineJoin(.round)
        // Mortarboard with a separated curved band and a right-hand tassel.
        context.move(to: CGPoint(x: 1.6, y: 19.5))
        context.addLine(to: CGPoint(x: 16, y: 26.2))
        context.addLine(to: CGPoint(x: 30.4, y: 19.5))
        context.addLine(to: CGPoint(x: 16, y: 12.8))
        context.closePath()
        context.setLineWidth(1.6)
        context.drawPath(using: .fillStroke)
        context.move(to: CGPoint(x: 6, y: 14.5))
        context.addLine(to: CGPoint(x: 16, y: 9.9))
        context.addLine(to: CGPoint(x: 26, y: 14.5))
        context.addLine(to: CGPoint(x: 26, y: 9))
        context.addCurve(to: CGPoint(x: 6, y: 9), control1: CGPoint(x: 21, y: 4),
                         control2: CGPoint(x: 11, y: 4))
        context.closePath()
        context.fillPath()
        context.setLineWidth(2)
        context.move(to: CGPoint(x: 29.5, y: 19))
        context.addLine(to: CGPoint(x: 29.5, y: 11))
        context.strokePath()
        context.fillEllipse(in: CGRect(x: 27.7, y: 8.5, width: 3.6, height: 3.6))
        let file = folder.appendingPathComponent("cap-\(size).png")
        let png = CGImageDestinationCreateWithURL(file as CFURL, "public.png" as CFString, 1, nil)!
        CGImageDestinationAddImage(png, context.makeImage()!, nil)
        precondition(CGImageDestinationFinalize(png))
    }
}
