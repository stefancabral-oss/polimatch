import Foundation
import Vision
import CoreImage
import ImageIO
import UniformTypeIdentifiers

// Uso: personmask <entrada.png> <saida.png>
// Gera a máscara da pessoa (branco = pessoa) do mesmo tamanho da entrada.
let args = CommandLine.arguments
guard args.count == 3 else { fatalError("uso: personmask in out") }
let inURL = URL(fileURLWithPath: args[1]), outURL = URL(fileURLWithPath: args[2])
guard let src = CGImageSourceCreateWithURL(inURL as CFURL, nil),
      let cg = CGImageSourceCreateImageAtIndex(src, 0, nil) else { fatalError("leitura") }
let request = VNGeneratePersonSegmentationRequest()
request.qualityLevel = .accurate
request.outputPixelFormat = kCVPixelFormatType_OneComponent8
let handler = VNImageRequestHandler(cgImage: cg, options: [:])
try handler.perform([request])
guard let buffer = request.results?.first?.pixelBuffer else { fatalError("sem resultado") }
var mask = CIImage(cvPixelBuffer: buffer)
let sx = CGFloat(cg.width) / mask.extent.width, sy = CGFloat(cg.height) / mask.extent.height
mask = mask.transformed(by: CGAffineTransform(scaleX: sx, y: sy))
let context = CIContext()
let gray = CGColorSpaceCreateDeviceGray()
guard let out = context.createCGImage(mask, from: CGRect(x: 0, y: 0, width: cg.width, height: cg.height), format: .L8, colorSpace: gray) else { fatalError("render") }
guard let dest = CGImageDestinationCreateWithURL(outURL as CFURL, UTType.png.identifier as CFString, 1, nil) else { fatalError("destino") }
CGImageDestinationAddImage(dest, out, nil)
CGImageDestinationFinalize(dest)
print("ok", cg.width, cg.height)
