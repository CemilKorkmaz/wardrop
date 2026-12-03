#import "WardropOpenCV.h"
#import <opencv2/opencv.hpp>
#import <opencv2/imgcodecs/ios.h>
#import <cmath>
#import <vector>
#import <algorithm>
#import <set>
#import <climits>

using namespace cv;

namespace {
const int kInputSize = 256;
const std::set<std::string> kSupported = {"top", "bottom", "dress", "outerwear"};

struct Span { int left; int right; bool valid; };

class BodyModel {
public:
  int width, height, top = 0, bottom = 0, centerX = 0;
  std::vector<Span> fullSpans;
  std::vector<Span> torsoSpans;

  BodyModel(const Mat &base) {
    width = base.cols;
    height = base.rows;
    Mat alpha;
    extractChannel(base, alpha, 3);
    std::vector<int> xs;
    int minY = height, maxY = 0;
    fullSpans.assign(height, {0, width - 1, false});
    torsoSpans.assign(height, {0, width - 1, false});
    for (int y = 0; y < height; y++) {
      const uchar *row = alpha.ptr<uchar>(y);
      int left = -1, right = -1;
      for (int x = 0; x < width; x++) {
        if (row[x] > 20) {
          if (left < 0) left = x;
          right = x;
          if (y >= height * 0.18 && y <= height * 0.48) xs.push_back(x);
        }
      }
      if (left >= 0) {
        fullSpans[y] = {left, right, true};
        minY = std::min(minY, y);
        maxY = std::max(maxY, y);
      }
    }
    top = minY;
    bottom = maxY;
    if (xs.empty()) centerX = width / 2;
    else {
      std::sort(xs.begin(), xs.end());
      centerX = xs[xs.size() / 2];
    }
    for (int y = 0; y < height; y++) {
      if (!fullSpans[y].valid) continue;
      const uchar *row = alpha.ptr<uchar>(y);
      std::vector<Span> runs;
      int start = -1;
      for (int x = fullSpans[y].left; x <= fullSpans[y].right; x++) {
        bool filled = row[x] > 20;
        if (filled && start < 0) start = x;
        if (!filled && start >= 0) { runs.push_back({start, x - 1, true}); start = -1; }
      }
      if (start >= 0) runs.push_back({start, fullSpans[y].right, true});
      Span selected = fullSpans[y];
      bool found = false;
      for (const auto &run : runs) {
        if (centerX >= run.left && centerX <= run.right) { selected = run; found = true; break; }
      }
      if (!found && !runs.empty()) {
        int bestDistance = INT_MAX;
        for (const auto &run : runs) {
          int distance = std::min(std::abs(run.left - centerX), std::abs(run.right - centerX));
          if (distance < bestDistance) { bestDistance = distance; selected = run; }
        }
      }
      torsoSpans[y] = selected;
    }
  }

  Span fullAt(int y) const {
    y = std::max(0, std::min(height - 1, y));
    if (fullSpans[y].valid) return fullSpans[y];
    for (int d = 1; d < height; d++) {
      if (y - d >= 0 && fullSpans[y - d].valid) return fullSpans[y - d];
      if (y + d < height && fullSpans[y + d].valid) return fullSpans[y + d];
    }
    return {0, width - 1, true};
  }

  Span torsoAt(int y) const {
    y = std::max(0, std::min(height - 1, y));
    if (torsoSpans[y].valid) return torsoSpans[y];
    for (int d = 1; d < height; d++) {
      if (y - d >= 0 && torsoSpans[y - d].valid) return torsoSpans[y - d];
      if (y + d < height && torsoSpans[y + d].valid) return torsoSpans[y + d];
    }
    return fullAt(y);
  }
};

Mat matFromImage(UIImage *image) {
  Mat mat;
  UIImageToMat(image, mat, true);
  if (mat.channels() == 3) cvtColor(mat, mat, COLOR_RGB2RGBA);
  if (mat.channels() != 4) mat = Mat();
  return mat;
}

void fillExternalContours(Mat &mask) {
  std::vector<std::vector<Point>> contours;
  findContours(mask, contours, RETR_EXTERNAL, CHAIN_APPROX_SIMPLE);
  if (!contours.empty()) drawContours(mask, contours, -1, Scalar(255), FILLED);
}

int selectGarmentComponent(Mat &mask, const std::string &category) {
  Mat labels, stats, centroids;
  int count = connectedComponentsWithStats(mask, labels, stats, centroids, 8, CV_32S);
  if (count <= 1) return 0;
  int best = 1;
  double bestScore = -1;
  for (int i = 1; i < count; i++) {
    double area = stats.at<int>(i, CC_STAT_AREA);
    if (area < 20) continue;
    double cx = centroids.at<double>(i, 0), cy = centroids.at<double>(i, 1);
    double centrality = 1.0 - std::min(1.0, std::abs(cx - mask.cols / 2.0) / (mask.cols * 0.6));
    double score = area * (0.5 + 0.5 * centrality);
    if (category == "top" || category == "outerwear") score *= cy < mask.rows * 0.65 ? 1.2 : 0.6;
    if (category == "bottom") score *= cy > mask.rows * 0.4 ? 1.2 : 0.6;
    if (score > bestScore) { bestScore = score; best = i; }
  }
  Mat selected;
  compare(labels, Scalar(best), selected, CMP_EQ);
  selected.convertTo(mask, CV_8U, 255.0);
  return best;
}

struct FaceBounds { bool valid = false; double top = 0, height = 0; };

FaceBounds faceBounds(const float *probabilities) {
  Mat face(kInputSize, kInputSize, CV_8U, Scalar(0));
  for (int i = 0; i < kInputSize * kInputSize; i++) {
    if (probabilities[i * 6 + 3] > 0.45f) face.data[i] = 255;
  }
  Mat labels, stats, centroids;
  int count = connectedComponentsWithStats(face, labels, stats, centroids, 8, CV_32S);
  FaceBounds result;
  int bestArea = 20;
  for (int i = 1; i < count; i++) {
    int area = stats.at<int>(i, CC_STAT_AREA);
    if (area > bestArea) {
      bestArea = area;
      result.valid = true;
      result.top = stats.at<int>(i, CC_STAT_TOP);
      result.height = stats.at<int>(i, CC_STAT_HEIGHT);
    }
  }
  return result;
}

int categoryCut(const Mat &mask, const std::string &category, FaceBounds face, int side, int yOffset) {
  std::vector<Point> points;
  findNonZero(mask, points);
  if (points.empty()) return -1;
  int minY = INT_MAX, maxY = INT_MIN, minX = INT_MAX, maxX = INT_MIN;
  for (const auto &p : points) {
    minY = std::min(minY, p.y); maxY = std::max(maxY, p.y);
    minX = std::min(minX, p.x); maxX = std::max(maxX, p.x);
  }
  int cut = -1;
  if (face.valid && face.height > 8) {
    double top = face.top * side / kInputSize - yOffset;
    double height = face.height * side / kInputSize;
    if (category == "top" || category == "outerwear") cut = (int)round(top + 4.0 * height);
    if (category == "bottom") cut = (int)round(top + 3.15 * height);
  } else {
    int h = maxY - minY + 1, w = maxX - minX + 1;
    if (h > 1.55 * w) {
      if (category == "top" || category == "outerwear") cut = minY + (int)round(h * 0.43);
      if (category == "bottom") cut = minY + (int)round(h * 0.36);
    }
  }
  if (cut < 0) return -1;
  int beyond = 0;
  for (const auto &p : points) {
    if (category == "bottom" && p.y < cut - 8) beyond++;
    if (category != "bottom" && p.y > cut + 8) beyond++;
  }
  return beyond > 100 ? cut : -1;
}

void applyCut(Mat &mask, const std::string &category, int cut) {
  if (cut < 0) return;
  cut = std::max(0, std::min(mask.rows, cut));
  Rect rect = category == "bottom" ? Rect(0, 0, mask.cols, cut) : Rect(0, cut, mask.cols, mask.rows - cut);
  if (rect.width > 0 && rect.height > 0) mask(rect).setTo(Scalar(0));
}

void grabCutRefine(const Mat &rgb, Mat &mask) {
  double scale = std::min(1.0, 768.0 / std::max(rgb.cols, rgb.rows));
  int rw = std::max(1, (int)round(rgb.cols * scale)), rh = std::max(1, (int)round(rgb.rows * scale));
  Mat smallRgb, smallMask;
  resize(rgb, smallRgb, Size(rw, rh), 0, 0, INTER_AREA);
  resize(mask, smallMask, Size(rw, rh), 0, 0, INTER_NEAREST);
  Mat gc(rh, rw, CV_8U, Scalar(GC_PR_BGD));
  gc.setTo(Scalar(GC_PR_FGD), smallMask);
  Mat eroded, dilated;
  erode(smallMask, eroded, getStructuringElement(MORPH_RECT, Size(9, 9)));
  dilate(smallMask, dilated, getStructuringElement(MORPH_ELLIPSE, Size(15, 9)));
  gc.setTo(Scalar(GC_FGD), eroded);
  Mat background;
  compare(dilated, Scalar(0), background, CMP_EQ);
  gc.setTo(Scalar(GC_BGD), background);
  Mat sure, probable, refined;
  compare(gc, Scalar(GC_FGD), sure, CMP_EQ);
  compare(gc, Scalar(GC_PR_FGD), probable, CMP_EQ);
  bitwise_or(sure, probable, refined);
  if (countNonZero(sure) == 0 || countNonZero(background) == 0) return;
  try {
    grabCut(smallRgb, gc, Rect(), Mat(), Mat(), 3, GC_INIT_WITH_MASK);
    compare(gc, Scalar(GC_FGD), sure, CMP_EQ);
    compare(gc, Scalar(GC_PR_FGD), probable, CMP_EQ);
    bitwise_or(sure, probable, refined);
    resize(refined, mask, Size(rgb.cols, rgb.rows), 0, 0, INTER_NEAREST);
  } catch (...) {
  }
}

Mat segmentGarment(const Mat &rgba, const std::string &category, NSData *probabilities) {
  Mat alpha;
  extractChannel(rgba, alpha, 3);
  if (!probabilities) {
    double minAlpha = 0, maxAlpha = 0;
    minMaxLoc(alpha, &minAlpha, &maxAlpha);
    if (minAlpha < 250) return alpha;
    return Mat();
  }
  if (probabilities.length != kInputSize * kInputSize * 6 * sizeof(float)) return Mat();
  const float *values = (const float *)probabilities.bytes;
  int width = rgba.cols, height = rgba.rows;
  int side = std::max(width, height);
  int xOffset = (side - width) / 2, yOffset = (side - height) / 2;
  Mat probability(kInputSize, kInputSize, CV_32F);
  for (int i = 0; i < kInputSize * kInputSize; i++) probability.at<float>(i) = values[i * 6 + 4];
  Mat squareProbability;
  resize(probability, squareProbability, Size(side, side), 0, 0, INTER_LINEAR);
  Mat mask;
  threshold(squareProbability(Rect(xOffset, yOffset, width, height)), mask, 0.45, 255, THRESH_BINARY);
  mask.convertTo(mask, CV_8U);
  morphologyEx(mask, mask, MORPH_OPEN, getStructuringElement(MORPH_ELLIPSE, Size(3, 3)));
  morphologyEx(mask, mask, MORPH_CLOSE, getStructuringElement(MORPH_ELLIPSE, Size(7, 7)));
  if (selectGarmentComponent(mask, category) == 0) return Mat();
  fillExternalContours(mask);
  FaceBounds face = faceBounds(values);
  int cut = categoryCut(mask, category, face, side, yOffset);
  applyCut(mask, category, cut);
  Mat rgb;
  cvtColor(rgba, rgb, COLOR_RGBA2RGB);
  grabCutRefine(rgb, mask);
  applyCut(mask, category, cut);
  GaussianBlur(mask, mask, Size(0, 0), 1.3);
  return mask;
}

Mat composite(const Mat &base, const Mat &current, const Mat &garment, const std::string &category, const Mat &mask) {
  std::vector<Point> points;
  findNonZero(mask, points);
  if (points.empty()) return current.clone();
  Rect sourceRect = boundingRect(points);
  if (sourceRect.width < 2 || sourceRect.height < 2) return current.clone();
  Mat source = garment(sourceRect).clone();
  int sw = sourceRect.width, sh = sourceRect.height;
  BodyModel body(base);
  double bodyHeight = body.bottom - body.top;
  double top = body.top + bodyHeight * (category == "bottom" ? 0.39 : 0.175);
  double bottom = body.top + bodyHeight * (category == "bottom" ? 0.91 : (category == "dress" ? 0.72 : 0.47));
  Mat mapX(body.height, body.width, CV_32F, Scalar(-1));
  Mat mapY(body.height, body.width, CV_32F, Scalar(-1));
  for (int y = 0; y < body.height; y++) {
    double v = (y - top) / (bottom - top);
    if (v < -0.03 || v > 1.03) continue;
    double vc = std::max(0.0, std::min(1.0, v));
    Span torso = body.torsoAt(y), full = body.fullAt(y);
    double torsoHalf = std::max(8.0, (torso.right - torso.left) / 2.0);
    double fullHalf = std::max(torsoHalf, (full.right - full.left) / 2.0);
    double half;
    if (category == "bottom") half = torsoHalf * (vc < 0.4 ? 1.06 : 0.88);
    else if (category == "dress") half = vc < 0.4 ? torsoHalf * 1.08 : torsoHalf * (1.08 + 0.65 * (vc - 0.4) / 0.6);
    else if (vc < 0.34) half = torsoHalf * 1.10 + (fullHalf - torsoHalf) * 0.28 * (1.0 - vc / 0.34);
    else half = torsoHalf * (1.07 + 0.02 * sin(vc * M_PI));
    double targetWidth = std::max(16.0, half * 2.0);
    double sxScale = sw / targetWidth;
    float *mx = mapX.ptr<float>(y);
    float *my = mapY.ptr<float>(y);
    for (int x = 0; x < body.width; x++) {
      mx[x] = sw / 2.0 + (x - body.centerX) * sxScale;
      my[x] = v * (sh - 1);
    }
  }
  Mat warped;
  remap(source, warped, mapX, mapY, INTER_LINEAR, BORDER_CONSTANT, Scalar(0, 0, 0, 0));
  Mat gray;
  cvtColor(base, gray, COLOR_RGBA2GRAY);
  GaussianBlur(gray, gray, Size(0, 0), 3);
  Mat shade;
  gray.convertTo(shade, CV_32F, 0.42 / 255.0);
  add(shade, Scalar(0.72), shade);
  min(shade, Scalar(1.10), shade);
  std::vector<Mat> garmentChannels, baseChannels, currentChannels, outputChannels;
  split(warped, garmentChannels);
  split(base, baseChannels);
  split(current, currentChannels);
  Mat alpha, inverse;
  garmentChannels[3].convertTo(alpha, CV_32F, 1.0 / 255.0);
  bitwise_not(garmentChannels[3], inverse);
  inverse.convertTo(inverse, CV_32F, 1.0 / 255.0);
  multiply(shade, alpha, shade);
  for (int c = 0; c < 3; c++) {
    Mat dst, ink;
    currentChannels[c].convertTo(dst, CV_32F);
    multiply(dst, inverse, dst);
    garmentChannels[c].convertTo(ink, CV_32F);
    multiply(ink, shade, ink);
    add(dst, ink, dst);
    dst.convertTo(dst, CV_8U);
    outputChannels.push_back(dst);
  }
  Mat outAlpha;
  add(baseChannels[3], garmentChannels[3], outAlpha);
  outputChannels.push_back(outAlpha);
  Mat output;
  merge(outputChannels, output);
  return output;
}
} // namespace

@implementation WardropOpenCV

+ (nullable UIImage *)segmentImage:(UIImage *)garment
                          category:(NSString *)category
                     probabilities:(nullable NSData *)probabilities {
  Mat garmentMat = matFromImage(garment);
  if (garmentMat.empty()) return nil;
  std::string cat = std::string(category.UTF8String ?: "top");
  Mat mask = segmentGarment(garmentMat, cat, probabilities);
  if (mask.empty()) return nil;
  std::vector<Mat> channels;
  split(garmentMat, channels);
  mask.copyTo(channels[3]);
  Mat output;
  merge(channels, output);
  return MatToUIImage(output);
}

+ (BOOL)imageHasAlpha:(UIImage *)image {
  Mat mat = matFromImage(image);
  if (mat.empty() || mat.channels() != 4) return NO;
  Mat alpha;
  extractChannel(mat, alpha, 3);
  double minAlpha = 0, maxAlpha = 0;
  minMaxLoc(alpha, &minAlpha, &maxAlpha);
  return minAlpha < 250;
}

+ (UIImage *)composeBase:(UIImage *)base
                current:(UIImage *)current
                garment:(UIImage *)garment
               category:(NSString *)category
          probabilities:(nullable NSData *)probabilities {
  Mat baseMat = matFromImage(base);
  Mat currentMat = matFromImage(current);
  Mat garmentMat = matFromImage(garment);
  if (baseMat.empty() || currentMat.empty() || garmentMat.empty()) return nil;
  std::string cat = std::string(category.UTF8String ?: "top");
  Mat mask = segmentGarment(garmentMat, cat, probabilities);
  if (mask.empty()) return nil;
  Mat output = composite(baseMat, currentMat, garmentMat, cat, mask);
  return MatToUIImage(output);
}

@end
