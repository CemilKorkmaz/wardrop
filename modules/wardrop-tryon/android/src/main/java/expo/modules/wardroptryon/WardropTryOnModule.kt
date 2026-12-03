package expo.modules.wardroptryon

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class WardropTryOnModule : Module() {
  private val engine by lazy {
    val context = appContext.reactContext ?: throw IllegalStateException("React context hazır değil.")
    TryOnEngine(context.applicationContext)
  }

  override fun definition() = ModuleDefinition {
    Name("WardropTryOn")

    Function("isAvailable") { true }

    AsyncFunction("composeOutfit") { options: Map<String, Any?> ->
      val mannequinUri = options["mannequinUri"] as? String
        ?: throw IllegalArgumentException("Manken görseli gerekli.")
      @Suppress("UNCHECKED_CAST")
      val rawGarments = options["garments"] as? List<Map<String, Any?>> ?: emptyList()
      val gender = options["gender"] as? String ?: "female"
      val view = options["view"] as? String ?: "front"
      val garments = rawGarments.mapNotNull { item ->
        val uri = item["uri"] as? String ?: return@mapNotNull null
        val category = item["category"] as? String ?: "top"
        GarmentInput(uri, category)
      }
      engine.compose(mannequinUri, garments, gender, view)
    }

    AsyncFunction("segmentGarment") { options: Map<String, Any?> ->
      val uri = options["uri"] as? String ?: throw IllegalArgumentException("Kıyafet fotoğrafı gerekli.")
      val category = options["category"] as? String ?: "top"
      engine.segment(uri, category)
    }
  }
}
