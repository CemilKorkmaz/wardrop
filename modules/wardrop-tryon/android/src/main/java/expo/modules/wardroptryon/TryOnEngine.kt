package expo.modules.wardroptryon

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.util.Log
import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import org.opencv.android.OpenCVLoader
import org.opencv.android.Utils
import org.opencv.core.Core
import org.opencv.core.CvType
import org.opencv.core.Mat
import org.opencv.core.MatOfByte
import org.opencv.core.MatOfFloat
import org.opencv.core.MatOfInt
import org.opencv.core.MatOfPoint
import org.opencv.core.Rect
import org.opencv.core.Scalar
import org.opencv.core.Size
import org.opencv.imgcodecs.Imgcodecs
import org.opencv.imgproc.Imgproc
import java.io.ByteArrayInputStream
import java.io.File
import java.net.URL
import java.nio.FloatBuffer
import java.util.Collections
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt
import androidx.exifinterface.media.ExifInterface

private const val TAG = "WardropTryOn"
private const val MODEL_ASSET = "selfie_multiclass_256x256.onnx"
private const val INPUT_SIZE = 256
private val SUPPORTED = setOf("top", "bottom", "dress", "outerwear")

data class GarmentInput(val uri: String, val category: String)

private class SegmentedGarment(
  val rgba: Mat,
  val mask: Mat,
) {
  fun release() {
    rgba.release()
    mask.release()
  }
}

/** A horizontal span of the mannequin silhouette on one image row. */
private class BodyModel(base: Mat) {
  val width = base.cols()
  val height = base.rows()
  val top: Int
  val bottom: Int
  val centerX: Int
  private val fullSpans = arrayOfNulls<IntArray>(height)
  private val torsoSpans = arrayOfNulls<IntArray>(height)
  private val lowerSpans = arrayOfNulls<IntArray>(height)

  init {
    val alpha = Mat()
    Core.extractChannel(base, alpha, 3)
    val bytes = ByteArray(width * height)
    alpha.get(0, 0, bytes)
    var minY = height
    var maxY = 0
    val xs = ArrayList<Int>()
    for (y in 0 until height) {
      var left = -1
      var right = -1
      for (x in 0 until width) {
        if ((bytes[y * width + x].toInt() and 0xff) > 20) {
          if (left < 0) left = x
          right = x
          if (y in (height * 0.18).toInt()..(height * 0.48).toInt()) xs.add(x)
        }
      }
      if (left >= 0) {
        fullSpans[y] = intArrayOf(left, right)
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
    top = minY
    bottom = maxY
    xs.sort()
    centerX = if (xs.isEmpty()) width / 2 else xs[xs.size / 2]
    for (y in 0 until height) {
      val full = fullSpans[y] ?: continue
      val runs = ArrayList<IntArray>()
      var start = -1
      for (x in full[0]..full[1]) {
        val filled = (bytes[y * width + x].toInt() and 0xff) > 20
        if (filled && start < 0) start = x
        if (!filled && start >= 0) {
          runs.add(intArrayOf(start, x - 1))
          start = -1
        }
      }
      if (start >= 0) runs.add(intArrayOf(start, full[1]))
      val containing = runs.firstOrNull { centerX in it[0]..it[1] }
      val nearest = runs.minByOrNull { minOf(kotlin.math.abs(it[0] - centerX), kotlin.math.abs(it[1] - centerX)) }
      torsoSpans[y] = containing ?: nearest ?: full
      // Aşağı giyim ve elbiselerde diz/bacak bölgesinde merkez iki bacağın
      // arasına düşer. Tek bacağı seçmek yerine merkeze en yakın sol ve sağ
      // bacağı birleştir; böylece alt giyim iki bacağa da uygulanır.
      val left = runs.filter { it[1] < centerX }.maxByOrNull { it[1] }
      val right = runs.filter { it[0] > centerX }.minByOrNull { it[0] }
      lowerSpans[y] = when {
        containing != null -> containing
        left != null && right != null -> intArrayOf(left[0], right[1])
        else -> torsoSpans[y]
      }
    }
    alpha.release()
  }

  fun fullSpan(y: Int): IntArray {
    val clamped = y.coerceIn(0, height - 1)
    fullSpans[clamped]?.let { return it }
    for (d in 1 until height) {
      if (clamped - d >= 0) fullSpans[clamped - d]?.let { return it }
      if (clamped + d < height) fullSpans[clamped + d]?.let { return it }
    }
    return intArrayOf(0, width - 1)
  }

  fun torsoSpan(y: Int): IntArray {
    val clamped = y.coerceIn(0, height - 1)
    torsoSpans[clamped]?.let { return it }
    for (d in 1 until height) {
      if (clamped - d >= 0) torsoSpans[clamped - d]?.let { return it }
      if (clamped + d < height) torsoSpans[clamped + d]?.let { return it }
    }
    return fullSpan(clamped)
  }

  fun lowerSpan(y: Int): IntArray {
    val clamped = y.coerceIn(0, height - 1)
    lowerSpans[clamped]?.let { return it }
    for (d in 1 until height) {
      if (clamped - d >= 0) lowerSpans[clamped - d]?.let { return it }
      if (clamped + d < height) lowerSpans[clamped + d]?.let { return it }
    }
    return torsoSpan(clamped)
  }
}

class TryOnEngine(private val context: Context) {
  private val env: OrtEnvironment by lazy { OrtEnvironment.getEnvironment() }
  private var session: OrtSession? = null

  @Synchronized
  private fun ensureOpenCv() {
    if (!openCvReady) {
      if (!OpenCVLoader.initDebug()) throw IllegalStateException("OpenCV başlatılamadı.")
      openCvReady = true
    }
  }

  @Synchronized
  private fun ortSession(): OrtSession {
    session?.let { return it }
    val bytes = context.assets.open(MODEL_ASSET).use { it.readBytes() }
    val options = OrtSession.SessionOptions().apply {
      setIntraOpNumThreads(2)
      setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT)
    }
    return env.createSession(bytes, options).also { session = it }
  }

  fun compose(
    mannequinUri: String,
    inputs: List<GarmentInput>,
    gender: String = "female",
    view: String = "front",
  ): Map<String, Any> {
    ensureOpenCv()
    val started = System.currentTimeMillis()
    val baseBitmap = decodeMannequin(mannequinUri, gender, view)
    val base = Mat()
    Utils.bitmapToMat(baseBitmap, base)
    if (base.channels() == 3) Imgproc.cvtColor(base, base, Imgproc.COLOR_RGB2RGBA)
    if (base.channels() != 4) throw IllegalArgumentException("Manken görseli okunamadı.")

    val hasDress = inputs.any { it.category == "dress" }
    val garments = inputs
      .filter { it.category in SUPPORTED }
      .filter { !hasDress || (it.category != "top" && it.category != "bottom") }
      .sortedBy { listOf("bottom", "top", "dress", "outerwear").indexOf(it.category) }
    if (garments.isEmpty()) throw IllegalArgumentException("2D giydirme için üst, alt, elbise veya dış giyim seç.")

    val body = BodyModel(base)
    var composed = base.clone()
    var count = 0
    var firstMaskUri: String? = null
    for (input in garments) {
      val segmented = segmentInternal(input.uri, input.category)
      try {
        if (count == 0) firstMaskUri = saveMask(segmented.mask)
        val next = composite(base, composed, segmented, body, input.category)
        composed.release()
        composed = next
        count++
      } finally {
        segmented.release()
      }
    }
    val output = File(context.cacheDir, "wardrop-tryon-${System.currentTimeMillis()}.png")
    if (!writePng(output, composed)) throw IllegalStateException("Sonuç kaydedilemedi.")
    val result = linkedMapOf<String, Any>(
      "uri" to Uri.fromFile(output).toString(),
      "width" to composed.cols(),
      "height" to composed.rows(),
      "garments" to count,
      "durationMs" to (System.currentTimeMillis() - started),
    )
    firstMaskUri?.let { result["maskUri"] = it }
    composed.release()
    base.release()
    return result
  }

  fun segment(uri: String, category: String): Map<String, Any> {
    ensureOpenCv()
    val garment = segmentInternal(uri, category)
    return try {
      val image = File(context.cacheDir, "wardrop-garment-${System.currentTimeMillis()}.png")
      val mask = File(context.cacheDir, "wardrop-mask-${System.currentTimeMillis()}.png")
      writePng(image, garment.rgba)
      writePng(mask, garment.mask)
      mapOf(
        "uri" to Uri.fromFile(image).toString(),
        "maskUri" to Uri.fromFile(mask).toString(),
      )
    } finally {
      garment.release()
    }
  }

  private fun segmentInternal(uri: String, category: String): SegmentedGarment {
    val bitmap = decodeBitmap(uri)
    val rgba = Mat()
    Utils.bitmapToMat(bitmap, rgba)
    if (rgba.channels() == 3) Imgproc.cvtColor(rgba, rgba, Imgproc.COLOR_RGB2RGBA)
    if (rgba.channels() != 4) throw IllegalArgumentException("Kıyafet görseli okunamadı.")

    val alpha = Mat()
    Core.extractChannel(rgba, alpha, 3)
    val alphaRange = Core.minMaxLoc(alpha)
    if (alphaRange.minVal < 250.0) {
      // Wardrop stores an extracted garment as a transparent PNG. Its alpha is
      // already more precise than a person parser, so use it directly.
      return SegmentedGarment(rgba, alpha)
    }
    alpha.release()

    val width = rgba.cols()
    val height = rgba.rows()
    val side = max(width, height)
    val xOffset = (side - width) / 2
    val yOffset = (side - height) / 2

    val rgb = Mat()
    Imgproc.cvtColor(rgba, rgb, Imgproc.COLOR_RGBA2RGB)
    val scaledWidth = max(1, (width * INPUT_SIZE.toDouble() / side).roundToInt())
    val scaledHeight = max(1, (height * INPUT_SIZE.toDouble() / side).roundToInt())
    val scaled = Mat()
    Imgproc.resize(rgb, scaled, Size(scaledWidth.toDouble(), scaledHeight.toDouble()), 0.0, 0.0, Imgproc.INTER_AREA)
    val canvas = Mat(INPUT_SIZE, INPUT_SIZE, CvType.CV_8UC3, Scalar(127.0, 127.0, 127.0))
    val pasteX = (INPUT_SIZE - scaledWidth) / 2
    val pasteY = (INPUT_SIZE - scaledHeight) / 2
    scaled.copyTo(canvas.submat(Rect(pasteX, pasteY, scaledWidth, scaledHeight)))

    val pixels = ByteArray(INPUT_SIZE * INPUT_SIZE * 3)
    canvas.get(0, 0, pixels)
    val input = FloatArray(INPUT_SIZE * INPUT_SIZE * 3)
    for (i in input.indices) input[i] = ((pixels[i].toInt() and 0xff) - 127.5f) / 127.5f

    val ort = ortSession()
    val inputName = ort.inputNames.first()
    OnnxTensor.createTensor(env, FloatBuffer.wrap(input), longArrayOf(1, INPUT_SIZE.toLong(), INPUT_SIZE.toLong(), 3)).use { tensor ->
      ort.run(Collections.singletonMap(inputName, tensor)).use { output ->
        val values = (output[0] as OnnxTensor).floatBuffer
        val clothes = FloatArray(INPUT_SIZE * INPUT_SIZE)
        val facePixels = ByteArray(INPUT_SIZE * INPUT_SIZE)
        for (i in 0 until INPUT_SIZE * INPUT_SIZE) {
          clothes[i] = values.get(i * 6 + 4)
          facePixels[i] = if (values.get(i * 6 + 3) > 0.45f) 255.toByte() else 0
        }
        val probability = Mat(INPUT_SIZE, INPUT_SIZE, CvType.CV_32F)
        probability.put(0, 0, clothes)
        val squareProbability = Mat()
        Imgproc.resize(probability, squareProbability, Size(side.toDouble(), side.toDouble()), 0.0, 0.0, Imgproc.INTER_LINEAR)
        val originalProbability = squareProbability.submat(Rect(xOffset, yOffset, width, height))
        val mask = Mat()
        Imgproc.threshold(originalProbability, mask, 0.45, 255.0, Imgproc.THRESH_BINARY)
        mask.convertTo(mask, CvType.CV_8U)
        Imgproc.morphologyEx(mask, mask, Imgproc.MORPH_OPEN, Imgproc.getStructuringElement(Imgproc.MORPH_ELLIPSE, Size(3.0, 3.0)))
        Imgproc.morphologyEx(mask, mask, Imgproc.MORPH_CLOSE, Imgproc.getStructuringElement(Imgproc.MORPH_ELLIPSE, Size(7.0, 7.0)))

        val faceMat = Mat(INPUT_SIZE, INPUT_SIZE, CvType.CV_8U)
        faceMat.put(0, 0, facePixels)
        val face = largestComponent(faceMat)
        val faceTop = if (face != null && face[3] > 8.0) face[1] * side / INPUT_SIZE - yOffset else null
        val faceHeight = if (face != null && face[3] > 8.0) face[3] * side / INPUT_SIZE else null

        selectGarmentComponent(mask, category)
        fillExternalContours(mask)
        val cut = categoryCut(mask, category, faceTop, faceHeight)
        if (cut != null) applyCut(mask, category, cut)
        refineWithGrabCut(rgb, mask, width, height)
        if (cut != null) applyCut(mask, category, cut)
        Imgproc.GaussianBlur(mask, mask, Size(0.0, 0.0), 1.3)
        val channels = ArrayList<Mat>(4)
        Core.split(rgba, channels)
        mask.copyTo(channels[3])
        val result = Mat()
        Core.merge(channels, result)
        channels.forEach { it.release() }
        probability.release(); squareProbability.release(); originalProbability.release(); faceMat.release()
        rgb.release(); scaled.release(); canvas.release()
        return SegmentedGarment(result, mask)
      }
    }
  }

  private fun largestComponent(mask: Mat): DoubleArray? {
    val labels = Mat(); val stats = Mat(); val centroids = Mat()
    val count = Imgproc.connectedComponentsWithStats(mask, labels, stats, centroids, 8, CvType.CV_32S)
    var best: DoubleArray? = null
    var bestArea = 20.0
    for (i in 1 until count) {
      val area = stats.get(i, Imgproc.CC_STAT_AREA)[0]
      if (area > bestArea) {
        bestArea = area
        best = doubleArrayOf(
          stats.get(i, Imgproc.CC_STAT_LEFT)[0],
          stats.get(i, Imgproc.CC_STAT_TOP)[0],
          stats.get(i, Imgproc.CC_STAT_WIDTH)[0],
          stats.get(i, Imgproc.CC_STAT_HEIGHT)[0],
          area,
        )
      }
    }
    labels.release(); stats.release(); centroids.release()
    return best
  }

  private fun selectGarmentComponent(mask: Mat, category: String) {
    val labels = Mat(); val stats = Mat(); val centroids = Mat()
    val count = Imgproc.connectedComponentsWithStats(mask, labels, stats, centroids, 8, CvType.CV_32S)
    if (count <= 1) throw IllegalStateException("Fotoğrafta giysi bulunamadı. Kıyafetin net göründüğü bir fotoğraf seç.")
    val width = mask.cols(); val height = mask.rows()
    var best = 1
    var bestScore = -1.0
    for (i in 1 until count) {
      val area = stats.get(i, Imgproc.CC_STAT_AREA)[0]
      if (area < 20) continue
      val cx = centroids.get(i, 0)[0]; val cy = centroids.get(i, 1)[0]
      val centrality = 1.0 - min(1.0, kotlin.math.abs(cx - width / 2.0) / (width * 0.6))
      var score = area * (0.5 + 0.5 * centrality)
      if (category == "top" || category == "outerwear") score *= if (cy < height * 0.65) 1.2 else 0.6
      if (category == "bottom") score *= if (cy > height * 0.4) 1.2 else 0.6
      if (score > bestScore) { bestScore = score; best = i }
    }
    val selected = Mat()
    Core.compare(labels, Scalar(best.toDouble()), selected, Core.CMP_EQ)
    selected.convertTo(mask, CvType.CV_8U, 255.0)
    labels.release(); stats.release(); centroids.release(); selected.release()
  }

  private fun fillExternalContours(mask: Mat) {
    val contours = ArrayList<MatOfPoint>()
    Imgproc.findContours(mask, contours, Mat(), Imgproc.RETR_EXTERNAL, Imgproc.CHAIN_APPROX_SIMPLE)
    if (contours.isNotEmpty()) Imgproc.drawContours(mask, contours, -1, Scalar(255.0), Imgproc.FILLED)
    contours.forEach { it.release() }
  }

  private fun categoryCut(mask: Mat, category: String, faceTop: Double?, faceHeight: Double?): Int? {
    val points = Mat()
    Core.findNonZero(mask, points)
    if (points.empty()) { points.release(); return null }
    val values = IntArray(points.total().toInt() * 2)
    points.get(0, 0, values)
    points.release()
    var minY = Int.MAX_VALUE; var maxY = Int.MIN_VALUE; var minX = Int.MAX_VALUE; var maxX = Int.MIN_VALUE
    var below: Int
    for (i in values.indices step 2) {
      val x = values[i]; val y = values[i + 1]
      minY = min(minY, y); maxY = max(maxY, y); minX = min(minX, x); maxX = max(maxX, x)
    }
    val cut = if (faceTop != null && faceHeight != null && faceHeight > 8.0) {
      when (category) {
        "top", "outerwear" -> (faceTop + 4.0 * faceHeight).roundToInt()
        "bottom" -> (faceTop + 3.15 * faceHeight).roundToInt()
        else -> null
      }
    } else {
      val h = maxY - minY + 1; val w = maxX - minX + 1
      if (h > 1.55 * w) when (category) {
        "top", "outerwear" -> minY + (h * 0.43).roundToInt()
        "bottom" -> minY + (h * 0.36).roundToInt()
        else -> null
      } else null
    }
    if (cut == null) return null
    var beyond = 0
    for (i in values.indices step 2) {
      val y = values[i + 1]
      if (category == "bottom" && y < cut - 8) beyond++
      if (category != "bottom" && y > cut + 8) beyond++
    }
    return if (beyond > 100) cut else null
  }

  private fun applyCut(mask: Mat, category: String, cut: Int) {
    val safe = cut.coerceIn(0, mask.rows())
    val rect = if (category == "bottom") Rect(0, 0, mask.cols(), safe) else Rect(0, safe, mask.cols(), mask.rows() - safe)
    if (rect.width > 0 && rect.height > 0) mask.submat(rect).setTo(Scalar(0.0))
  }

  private fun refineWithGrabCut(rgb: Mat, mask: Mat, width: Int, height: Int) {
    val scale = min(1.0, 768.0 / max(width, height))
    val rw = max(1, (width * scale).roundToInt()); val rh = max(1, (height * scale).roundToInt())
    val smallRgb = Mat(); Imgproc.resize(rgb, smallRgb, Size(rw.toDouble(), rh.toDouble()), 0.0, 0.0, Imgproc.INTER_AREA)
    val smallMask = Mat(); Imgproc.resize(mask, smallMask, Size(rw.toDouble(), rh.toDouble()), 0.0, 0.0, Imgproc.INTER_NEAREST)
    val gc = Mat(rh, rw, CvType.CV_8U, Scalar(Imgproc.GC_PR_BGD.toDouble()))
    gc.setTo(Scalar(Imgproc.GC_PR_FGD.toDouble()), smallMask)
    val eroded = Mat(); val dilated = Mat()
    Imgproc.erode(smallMask, eroded, Mat(9, 9, CvType.CV_8U, Scalar(1.0)))
    Imgproc.dilate(smallMask, dilated, Imgproc.getStructuringElement(Imgproc.MORPH_ELLIPSE, Size(15.0, 9.0)))
    gc.setTo(Scalar(Imgproc.GC_FGD.toDouble()), eroded)
    val background = Mat(); Core.compare(dilated, Scalar(0.0), background, Core.CMP_EQ)
    gc.setTo(Scalar(Imgproc.GC_BGD.toDouble()), background)
    val sure = Mat(); val probable = Mat(); val refined = Mat()
    Core.compare(gc, Scalar(Imgproc.GC_FGD.toDouble()), sure, Core.CMP_EQ)
    Core.compare(gc, Scalar(Imgproc.GC_PR_FGD.toDouble()), probable, Core.CMP_EQ)
    Core.bitwise_or(sure, probable, refined)
    if (Core.countNonZero(sure) == 0 || Core.countNonZero(background) == 0) return
    try {
      Imgproc.grabCut(smallRgb, gc, Rect(), Mat(), Mat(), 3, Imgproc.GC_INIT_WITH_MASK)
      Core.compare(gc, Scalar(Imgproc.GC_FGD.toDouble()), sure, Core.CMP_EQ)
      Core.compare(gc, Scalar(Imgproc.GC_PR_FGD.toDouble()), probable, Core.CMP_EQ)
      Core.bitwise_or(sure, probable, refined)
      Imgproc.resize(refined, mask, Size(width.toDouble(), height.toDouble()), 0.0, 0.0, Imgproc.INTER_NEAREST)
    } catch (_: Exception) {
      // The neural mask is a safe fallback if GrabCut cannot converge.
    }
    smallRgb.release(); smallMask.release(); gc.release(); eroded.release(); dilated.release()
    background.release(); sure.release(); probable.release(); refined.release()
  }

  private fun composite(base: Mat, current: Mat, garment: SegmentedGarment, body: BodyModel, category: String): Mat {
    val points = Mat()
    Core.findNonZero(garment.mask, points)
    if (points.empty()) { points.release(); return current.clone() }
    val bounds = IntArray(points.total().toInt() * 2)
    points.get(0, 0, bounds)
    points.release()
    var minX = Int.MAX_VALUE; var minY = Int.MAX_VALUE; var maxX = Int.MIN_VALUE; var maxY = Int.MIN_VALUE
    for (i in bounds.indices step 2) {
      minX = min(minX, bounds[i]); maxX = max(maxX, bounds[i])
      minY = min(minY, bounds[i + 1]); maxY = max(maxY, bounds[i + 1])
    }
    val sourceRect = Rect(minX, minY, maxX - minX + 1, maxY - minY + 1)
    if (sourceRect.width < 2 || sourceRect.height < 2) return current.clone()
    val source = Mat(garment.rgba, sourceRect).clone()
    val sw = sourceRect.width; val sh = sourceRect.height
    val bodyHeight = (body.bottom - body.top).toDouble()
    val top = body.top + bodyHeight * when (category) {
      "bottom" -> 0.39
      "dress" -> 0.175
      else -> 0.175
    }
    val bottom = body.top + bodyHeight * when (category) {
      "bottom" -> 0.91
      "dress" -> 0.72
      else -> 0.47
    }
    val mapX = Mat(body.height, body.width, CvType.CV_32F, Scalar(-1.0))
    val mapY = Mat(body.height, body.width, CvType.CV_32F, Scalar(-1.0))
    val rowX = FloatArray(body.width)
    val rowY = FloatArray(body.width)
    for (y in 0 until body.height) {
      val v = (y - top) / (bottom - top)
      if (v < -0.03 || v > 1.03) continue
      val vc = v.coerceIn(0.0, 1.0)
      val torso = if (category == "bottom" || category == "dress") body.lowerSpan(y) else body.torsoSpan(y)
      val full = body.fullSpan(y)
      val torsoHalf = max(8.0, (torso[1] - torso[0]) / 2.0)
      val fullHalf = max(torsoHalf, (full[1] - full[0]) / 2.0)
      val half = when (category) {
        "bottom" -> torsoHalf * if (vc < 0.4) 1.06 else 0.96
        "dress" -> if (vc < 0.4) torsoHalf * 1.08 else torsoHalf * (1.08 + 0.65 * (vc - 0.4) / 0.6)
        else -> if (vc < 0.34) torsoHalf * 1.10 + (fullHalf - torsoHalf) * 0.28 * (1.0 - vc / 0.34)
        else torsoHalf * (1.07 + 0.02 * kotlin.math.sin(vc * Math.PI))
      }
      val targetWidth = max(16.0, half * 2.0)
      val sxScale = sw / targetWidth
      for (x in 0 until body.width) {
        rowX[x] = (sw / 2.0 + (x - body.centerX) * sxScale).toFloat()
        rowY[x] = (v * (sh - 1)).toFloat()
      }
      mapX.put(y, 0, rowX)
      mapY.put(y, 0, rowY)
    }
    val warped = Mat()
    Imgproc.remap(source, warped, mapX, mapY, Imgproc.INTER_LINEAR, Core.BORDER_CONSTANT, Scalar(0.0, 0.0, 0.0, 0.0))
    mapX.release(); mapY.release(); source.release()

    val gray = Mat()
    Imgproc.cvtColor(base, gray, Imgproc.COLOR_RGBA2GRAY)
    Imgproc.GaussianBlur(gray, gray, Size(0.0, 0.0), 3.0)
    val shade = Mat()
    gray.convertTo(shade, CvType.CV_32F, 0.42 / 255.0)
    Core.add(shade, Scalar(0.72), shade)
    Core.min(shade, Scalar(1.10), shade)
    gray.release()

    val garmentChannels = ArrayList<Mat>(4)
    Core.split(warped, garmentChannels)
    val alpha = Mat(); garmentChannels[3].convertTo(alpha, CvType.CV_32F, 1.0 / 255.0)
    val inverse = Mat(); Core.bitwise_not(garmentChannels[3], inverse)
    inverse.convertTo(inverse, CvType.CV_32F, 1.0 / 255.0)
    Core.multiply(shade, alpha, shade)

    val baseChannels = ArrayList<Mat>(4)
    val currentChannels = ArrayList<Mat>(4)
    val outputChannels = ArrayList<Mat>(4)
    Core.split(base, baseChannels)
    Core.split(current, currentChannels)
    for (c in 0 until 3) {
      val dst = Mat()
      currentChannels[c].convertTo(dst, CvType.CV_32F)
      Core.multiply(dst, inverse, dst)
      val ink = Mat()
      garmentChannels[c].convertTo(ink, CvType.CV_32F)
      Core.multiply(ink, shade, ink)
      Core.add(dst, ink, dst)
      dst.convertTo(dst, CvType.CV_8U)
      outputChannels.add(dst)
      ink.release()
    }
    val outAlpha = Mat()
    Core.add(baseChannels[3], garmentChannels[3], outAlpha)
    outputChannels.add(outAlpha)
    val output = Mat()
    Core.merge(outputChannels, output)
    baseChannels.forEach { it.release() }; currentChannels.forEach { it.release() }; outputChannels.forEach { it.release() }
    garmentChannels.forEach { it.release() }
    alpha.release(); inverse.release(); shade.release(); warped.release()
    return output
  }

  private fun saveMask(mask: Mat): String {
    val file = File(context.cacheDir, "wardrop-mask-${System.currentTimeMillis()}.png")
    writePng(file, mask)
    return Uri.fromFile(file).toString()
  }

  private fun writePng(file: File, image: Mat): Boolean {
    if (image.channels() == 4) {
      val bgra = Mat()
      Imgproc.cvtColor(image, bgra, Imgproc.COLOR_RGBA2BGRA)
      val ok = Imgcodecs.imwrite(file.absolutePath, bgra)
      bgra.release()
      return ok
    }
    if (image.channels() == 3) {
      val bgr = Mat()
      Imgproc.cvtColor(image, bgr, Imgproc.COLOR_RGB2BGR)
      val ok = Imgcodecs.imwrite(file.absolutePath, bgr)
      bgr.release()
      return ok
    }
    return Imgcodecs.imwrite(file.absolutePath, image)
  }

  /**
   * React Native's release asset resolver may hand us a bare Android resource
   * name instead of a readable file URI. Try the supplied URI first, then the
   * mannequin PNG bundled in this Expo module's assets. The fallback is keyed
   * by the gender/view already sent from JavaScript, so composing never depends
   * on a content provider being registered for a resource identifier.
   */
  private fun decodeMannequin(uri: String, gender: String, view: String): Bitmap {
    if (uri.isNotBlank()) {
      try {
        return decodeBitmap(uri)
      } catch (error: Exception) {
        Log.w(TAG, "Bundled mannequin URI could not be read: $uri", error)
      }
    }
    val safeGender = if (gender == "male") "male" else "female"
    val safeView = if (view == "back") "back" else "front"
    val path = "mannequin/${safeGender}_${safeView}.png"
    val bytes = try {
      context.assets.open(path).use { it.readBytes() }
    } catch (error: Exception) {
      throw IllegalArgumentException("Manken görseli açılamadı: $path", error)
    }
    return decodeImageBytes(bytes)
  }

  private fun decodeBitmap(uri: String): Bitmap = decodeImageBytes(readBytes(uri))

  private fun decodeImageBytes(bytes: ByteArray): Bitmap {
    val options = BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.ARGB_8888 }
    var bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
      ?: throw IllegalArgumentException("Görsel açılamadı.")
    val orientation = try {
      ExifInterface(ByteArrayInputStream(bytes)).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
    } catch (_: Exception) { ExifInterface.ORIENTATION_NORMAL }
    val rotation = when (orientation) {
      ExifInterface.ORIENTATION_ROTATE_90 -> 90f
      ExifInterface.ORIENTATION_ROTATE_180 -> 180f
      ExifInterface.ORIENTATION_ROTATE_270 -> 270f
      else -> 0f
    }
    if (rotation != 0f) {
      val matrix = Matrix().apply { postRotate(rotation) }
      bitmap = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
    }
    val largest = max(bitmap.width, bitmap.height)
    if (largest > 1280) {
      val scale = 1280.0 / largest
      bitmap = Bitmap.createScaledBitmap(bitmap, max(1, (bitmap.width * scale).roundToInt()), max(1, (bitmap.height * scale).roundToInt()), true)
    }
    return bitmap
  }

  private fun readBytes(uri: String): ByteArray {
    if (uri.startsWith("data:", ignoreCase = true)) {
      val base64 = uri.substringAfter(',', "")
      if (base64.isEmpty()) throw IllegalArgumentException("Görsel verisi okunamadı.")
      return android.util.Base64.decode(base64, android.util.Base64.DEFAULT)
    }
    val resourceCandidate = when {
      uri.startsWith("file:///android_res/") -> uri.substringAfterLast('/')
      !uri.contains("://") -> uri.substringAfterLast('/')
      else -> null
    }
    if (resourceCandidate != null) {
      val name = resourceCandidate.substringBeforeLast('.').substringBefore('?')
      name.toIntOrNull()?.let { id ->
        try {
          return context.resources.openRawResource(id).use { it.readBytes() }
        } catch (_: Exception) {
        }
      }
      for (type in listOf("drawable", "raw", "mipmap")) {
        for (packageName in listOf(context.packageName, null)) {
          val id = context.resources.getIdentifier(name, type, packageName)
          if (id != 0) {
            try {
              return context.resources.openRawResource(id).use { it.readBytes() }
            } catch (_: Exception) {
            }
          }
        }
      }
      // Some Expo builds keep bundled files under the APK's assets folder
      // instead of the compiled Android resource table.
      val assetName = uri.substringBefore('?').trimStart('/')
      for (path in listOf(assetName, "$assetName.png", "assets/$assetName", "assets/$assetName.png")) {
        try {
          return context.assets.open(path).use { it.readBytes() }
        } catch (_: Exception) {
        }
      }
    }
    val parsed = Uri.parse(uri)
    return when (parsed.scheme?.lowercase()) {
      "http", "https" -> URL(uri).openStream().use { it.readBytes() }
      "file" -> File(parsed.path ?: uri).readBytes()
      "android.resource" -> {
        val id = uri.substringAfterLast('/').substringBefore('?').toIntOrNull()
          ?: throw IllegalArgumentException("Android kaynağı okunamadı.")
        context.resources.openRawResource(id).use { it.readBytes() }
      }
      else -> context.contentResolver.openInputStream(parsed)?.use { it.readBytes() }
        ?: File(uri).readBytes()
    }
  }

  companion object {
    private var openCvReady = false
  }
}
