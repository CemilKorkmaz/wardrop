import ExpoModulesCore
import UIKit

public class WardropTryOnModule: Module {
  private let segmentation = SegmentationEngine()
  private let supported = Set(["top", "bottom", "dress", "outerwear"])

  public func definition() -> ModuleDefinition {
    Name("WardropTryOn")

    Function("isAvailable") { true }

    AsyncFunction("composeOutfit") { (options: [String: Any]) throws -> [String: Any] in
      let started = Date()
      let mannequinUri = options["mannequinUri"] as? String ?? ""
      let gender = options["gender"] as? String ?? "female"
      let view = options["view"] as? String ?? "front"
      let rawGarments = options["garments"] as? [[String: Any]] ?? []
      let base: UIImage
      do {
        base = try loadTryOnImage(mannequinUri)
      } catch {
        base = try loadBundledMannequin(gender: gender, view: view)
      }
      var current = base
      let hasDress = rawGarments.contains { ($0["category"] as? String) == "dress" }
      var parsed: [(uri: String, category: String)] = []
      for item in rawGarments {
        guard let uri = item["uri"] as? String else { continue }
        let category = item["category"] as? String ?? "top"
        if !supported.contains(category) { continue }
        if hasDress && (category == "top" || category == "bottom") { continue }
        parsed.append((uri, category))
      }
      let order = ["bottom": 0, "top": 1, "dress": 2, "outerwear": 3]
      parsed.sort { (order[$0.category] ?? 9) < (order[$1.category] ?? 9) }
      if parsed.isEmpty { throw TryOnError("2D giydirme için üst, alt, elbise veya dış giyim seç.") }
      var count = 0
      var firstMask: String? = nil
      for garment in parsed {
        let image = try loadTryOnImage(garment.uri)
        let hasAlpha = WardropOpenCV.imageHasAlpha(image)
        let probabilities = hasAlpha ? nil : try segmentation.probabilities(for: image)
        if count == 0 && !hasAlpha, let probabilities {
          firstMask = try self.saveMask(probabilities: probabilities, garment: image, category: garment.category)
        }
        guard let next = WardropOpenCV.composeBase(
          base,
          current: current,
          garment: image,
          category: garment.category,
          probabilities: probabilities
        ) else {
          throw TryOnError("Kıyafet fotoğrafındaki giysi ayrılamadı. Giysinin net göründüğü bir fotoğraf seç.")
        }
        current = next
        count += 1
      }
      let output = try self.saveImage(current, prefix: "wardrop-tryon")
      var result: [String: Any] = [
        "uri": output.absoluteString,
        "width": Int(current.size.width * current.scale),
        "height": Int(current.size.height * current.scale),
        "garments": count,
        "durationMs": Int(Date().timeIntervalSince(started) * 1000),
      ]
      if let firstMask { result["maskUri"] = firstMask }
      return result
    }

    AsyncFunction("segmentGarment") { (options: [String: Any]) throws -> [String: Any] in
      guard let uri = options["uri"] as? String else { throw TryOnError("Kıyafet fotoğrafı gerekli.") }
      let category = options["category"] as? String ?? "top"
      let image = try loadTryOnImage(uri)
      let hasAlpha = WardropOpenCV.imageHasAlpha(image)
      let probabilities = hasAlpha ? nil : try self.segmentation.probabilities(for: image)
      guard let segmented = WardropOpenCV.segmentImage(image, category: category, probabilities: probabilities) else {
        throw TryOnError("Giysi ayrılamadı.")
      }
      let imageUri = try self.saveImage(segmented, prefix: "wardrop-garment")
      let maskUri = try self.saveMask(probabilities: probabilities, garment: image, category: category) ?? imageUri
      return ["uri": imageUri, "maskUri": maskUri]
    }
  }

  private func loadBundledMannequin(gender: String, view: String) throws -> UIImage {
    let safeGender = gender == "male" ? "male" : "female"
    let safeView = view == "back" ? "back" : "front"
    let name = "wardrop_mannequin_\(safeGender)_\(safeView)"
    let bundles = [Bundle.main, Bundle(for: WardropTryOnModule.self)]
    for bundle in bundles {
      if let url = bundle.url(forResource: name, withExtension: "png"),
         let data = try? Data(contentsOf: url),
         let image = UIImage(data: data) {
        return normalizedImage(image)
      }
    }
    throw TryOnError("Manken görseli açılamadı.")
  }

  private func saveImage(_ image: UIImage, prefix: String) throws -> URL {
    guard let data = image.pngData() else { throw TryOnError("Sonuç kaydedilemedi.") }
    let directory = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let url = directory.appendingPathComponent("\(prefix)-\(Int(Date().timeIntervalSince1970 * 1000)).png")
    try data.write(to: url)
    return url
  }

  private func saveMask(probabilities: Data?, garment: UIImage, category: String) throws -> String? {
    guard let segmented = WardropOpenCV.segmentImage(garment, category: category, probabilities: probabilities),
          let data = segmented.pngData() else { return nil }
    let directory = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let url = directory.appendingPathComponent("wardrop-mask-\(Int(Date().timeIntervalSince1970 * 1000)).png")
    try data.write(to: url)
    return url.absoluteString
  }
}
