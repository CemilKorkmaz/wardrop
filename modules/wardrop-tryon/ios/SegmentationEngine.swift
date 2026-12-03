import CoreML
import UIKit

final class SegmentationEngine {
  private static let modelName = "selfie_multiclass_256x256"
  private static let side = 256
  private lazy var model: MLModel? = Self.loadModel()
  private var inputName: String? = nil
  private var outputName: String? = nil

  private static func loadModel() -> MLModel? {
    var bundles = [Bundle(for: SegmentationEngine.self), Bundle.main] + Bundle.allBundles
    for parent in [Bundle(for: SegmentationEngine.self), Bundle.main] {
      if let url = parent.url(forResource: "wardrop-tryon", withExtension: "bundle"),
         let resourceBundle = Bundle(url: url) {
        bundles.append(resourceBundle)
      }
    }
    let configuration = MLModelConfiguration()
    configuration.computeUnits = .all
    for bundle in bundles {
      if let url = bundle.url(forResource: modelName, withExtension: "mlmodelc") {
        return try? MLModel(contentsOf: url, configuration: configuration)
      }
      if let url = bundle.url(forResource: modelName, withExtension: "mlmodel"),
         let compiled = try? MLModel.compileModel(at: url) {
        return try? MLModel(contentsOf: compiled, configuration: configuration)
      }
    }
    return nil
  }

  func probabilities(for image: UIImage) throws -> Data {
    guard let model else { throw TryOnError("Core ML segmentasyon modeli yüklenemedi.") }
    if inputName == nil { inputName = model.modelDescription.inputDescriptionsByName.keys.first }
    if outputName == nil { outputName = model.modelDescription.outputDescriptionsByName.keys.first }
    guard let inputName, let outputName else { throw TryOnError("Core ML model giriş/çıkışı okunamadı.") }
    let input = try Self.inputArray(from: image)
    let provider = try MLDictionaryFeatureProvider(dictionary: [inputName: MLFeatureValue(multiArray: input)])
    let output = try model.prediction(from: provider)
    guard let array = output.featureValue(for: outputName)?.multiArrayValue else {
      throw TryOnError("Core ML segmentasyon çıktısı okunamadı.")
    }
    return Self.packedFloats(from: array)
  }

  private static func inputArray(from image: UIImage) throws -> MLMultiArray {
    let normalized = normalizedImage(image)
    guard let cgImage = normalized.cgImage else { throw TryOnError("Kıyafet görseli hazırlanamadı.") }
    let width = cgImage.width
    let height = cgImage.height
    let side = max(width, height)
    let scaledWidth = max(1, Int(round(Double(width) * 256.0 / Double(side))))
    let scaledHeight = max(1, Int(round(Double(height) * 256.0 / Double(side))))
    let originX = (256 - scaledWidth) / 2
    let originY = (256 - scaledHeight) / 2
    var pixels = [UInt8](repeating: 0, count: 256 * 256 * 4)
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    guard let context = CGContext(
      data: &pixels,
      width: 256,
      height: 256,
      bitsPerComponent: 8,
      bytesPerRow: 256 * 4,
      space: colorSpace,
      bitmapInfo: CGImageAlphaPremultipliedLast.rawValue
    ) else { throw TryOnError("Kıyafet görseli hazırlanamadı.") }
    context.setFillColor(red: 127.0 / 255.0, green: 127.0 / 255.0, blue: 127.0 / 255.0, alpha: 1)
    context.fill(CGRect(x: 0, y: 0, width: 256, height: 256))
    context.interpolationQuality = .high
    context.draw(cgImage, in: CGRect(x: originX, y: originY, width: scaledWidth, height: scaledHeight))

    let array = try MLMultiArray(shape: [1, 256, 256, 3], dataType: .float32)
    let pointer = array.dataPointer.bindMemory(to: Float32.self, capacity: array.count)
    for index in 0..<(256 * 256) {
      pointer[index * 3] = (Float(pixels[index * 4]) - 127.5) / 127.5
      pointer[index * 3 + 1] = (Float(pixels[index * 4 + 1]) - 127.5) / 127.5
      pointer[index * 3 + 2] = (Float(pixels[index * 4 + 2]) - 127.5) / 127.5
    }
    return array
  }

  private static func packedFloats(from array: MLMultiArray) -> Data {
    let shape = array.shape.map { Int(truncating: $0) }
    let strides = array.strides.map { Int(truncating: $0) }
    let channels = shape.last ?? 6
    let height = shape.count >= 3 ? shape[shape.count - 3] : 256
    let width = shape.count >= 2 ? shape[shape.count - 2] : 256
    var packed = [Float](repeating: 0, count: 256 * 256 * 6)
    let pointer = array.dataPointer.bindMemory(to: Float32.self, capacity: array.count)
    for y in 0..<min(height, 256) {
      for x in 0..<min(width, 256) {
        for channel in 0..<min(channels, 6) {
          let sourceOffset = y * strides[shape.count - 3] + x * strides[shape.count - 2] + channel * strides[shape.count - 1]
          packed[(y * 256 + x) * 6 + channel] = pointer[sourceOffset]
        }
      }
    }
    return packed.withUnsafeBufferPointer { Data(buffer: $0) }
  }
}

func normalizedImage(_ image: UIImage) -> UIImage {
  if image.imageOrientation == .up, image.cgImage != nil { return image }
  let format = UIGraphicsImageRendererFormat.default()
  format.scale = image.scale
  return UIGraphicsImageRenderer(size: image.size, format: format).image { _ in
    image.draw(in: CGRect(origin: .zero, size: image.size))
  }
}

struct TryOnError: LocalizedError {
  let message: String
  init(_ message: String) { self.message = message }
  var errorDescription: String? { message }
}

func loadTryOnImage(_ uri: String) throws -> UIImage {
  if uri.lowercased().hasPrefix("data:") {
    guard let comma = uri.firstIndex(of: ",") else {
      throw TryOnError("Görsel verisi okunamadı.")
    }
    let encoded = String(uri[uri.index(after: comma)...])
    guard let data = Data(base64Encoded: encoded, options: .ignoreUnknownCharacters),
          let image = UIImage(data: data) else {
      throw TryOnError("Görsel verisi okunamadı.")
    }
    return normalizedImage(image)
  }
  guard let url = URL(string: uri) else { throw TryOnError("Görsel adresi geçersiz.") }
  if url.scheme == "http" || url.scheme == "https" {
    let semaphore = DispatchSemaphore(value: 0)
    var data: Data?
    var failure: Error?
    URLSession.shared.dataTask(with: url) { response, error in
      data = response
      failure = error
      semaphore.signal()
    }.resume()
    semaphore.wait()
    if let failure { throw failure }
    guard let data, let image = UIImage(data: data) else { throw TryOnError("Kıyafet fotoğrafı indirilemedi.") }
    return normalizedImage(image)
  }
  let path = url.isFileURL ? url.path : uri
  guard let image = UIImage(contentsOfFile: path) else { throw TryOnError("Kıyafet fotoğrafı açılamadı.") }
  return normalizedImage(image)
}
