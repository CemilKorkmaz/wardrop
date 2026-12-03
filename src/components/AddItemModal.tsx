import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ColorDot, TextField } from './ui';
import BarcodeScanner from './BarcodeScanner';
import { useWardrobe } from '../context/WardrobeContext';
import { prepareImage } from '../lib/images';
import { extractGarmentImage } from '../lib/garment';
import { inferCategory, productFromBarcode, productFromUrl } from '../lib/products';
import { categoryLabels, colors, fonts, radius, spacing, palette } from '../theme';
import type { Category, ItemSource } from '../types';

const categories: Category[] = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'bag', 'accessory'];

interface Props {
  visible: boolean;
  onClose: () => void;
  onAdded?: () => void;
}

export default function AddItemModal({ visible, onClose, onAdded }: Props) {
  const { addItem } = useWardrobe();
  const insets = useSafeAreaInsets();
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [base64, setBase64] = useState<string | undefined>();
  const [imageMimeType, setImageMimeType] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [originalImage, setOriginalImage] = useState<{ uri: string; base64?: string; mimeType: 'image/jpeg' | 'image/png' } | null>(null);
  const [garmentImage, setGarmentImage] = useState<{ uri: string; base64: string } | null>(null);
  const [showGarment, setShowGarment] = useState(false);
  const [remoteImageUrl, setRemoteImageUrl] = useState<string | undefined>();
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<Category>('top');
  const [color, setColor] = useState(palette[0]);
  const [isPublic, setIsPublic] = useState(true);
  const [source, setSource] = useState<ItemSource>('photo');
  const [barcode, setBarcode] = useState<string | undefined>();
  const [scanner, setScanner] = useState(false);
  const [linkMode, setLinkMode] = useState(false);
  const [productLink, setProductLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyText, setBusyText] = useState('');

  useEffect(() => {
    if (visible) reset();
  }, [visible]);

  function reset() {
    setImageUri(null);
    setBase64(undefined);
    setImageMimeType('image/jpeg');
    setOriginalImage(null);
    setGarmentImage(null);
    setShowGarment(false);
    setRemoteImageUrl(undefined);
    setName('');
    setBrand('');
    setCategory('top');
    setColor(palette[0]);
    setIsPublic(true);
    setSource('photo');
    setBarcode(undefined);
    setLinkMode(false);
    setProductLink('');
    setBusy(false);
  }

  async function extractAndApply(uri: string, nextCategory: Category) {
    setBusyText('Kıyafet ayıklanıyor…');
    const result = await extractGarmentImage(uri, nextCategory);
    if (!result) {
      setGarmentImage(null);
      setShowGarment(false);
      setImageUri(uri);
      setBase64(uri.startsWith('data:') ? uri.slice(uri.indexOf(',') + 1) : undefined);
      setImageMimeType('image/jpeg');
      return false;
    }
    setGarmentImage({ uri: result.dataUri, base64: result.base64 });
    setImageUri(result.dataUri);
    setBase64(result.base64);
    setImageMimeType('image/png');
    setShowGarment(true);
    return true;
  }

  function showImageMode(useGarment: boolean) {
    if (useGarment && garmentImage) {
      setShowGarment(true);
      setImageUri(garmentImage.uri);
      setBase64(garmentImage.base64);
      setImageMimeType('image/png');
      return;
    }
    if (originalImage) {
      setShowGarment(false);
      setImageUri(originalImage.uri);
      setBase64(originalImage.base64);
      setImageMimeType(originalImage.mimeType);
    }
  }

  async function changeCategory(nextCategory: Category) {
    if (nextCategory === category) return;
    setCategory(nextCategory);
    if (!originalImage) return;
    setBusy(true);
    try {
      await extractAndApply(originalImage.uri, nextCategory);
    } finally {
      setBusy(false);
    }
  }

  async function pick(fromCamera: boolean) {
    try {
      const permission = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('İzin gerekli', fromCamera ? 'Kıyafet fotoğrafı çekmek için kamera izni vermelisin.' : 'Galeriden fotoğraf seçmek için izin vermelisin.');
        return;
      }
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [3, 4], quality: 0.85 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [3, 4], quality: 0.85 });
      if (result.canceled || !result.assets?.[0]) return;
      setBusy(true);
      setBusyText('Fotoğraf hazırlanıyor…');
      const prepared = await prepareImage(result.assets[0].uri);
      setOriginalImage({ uri: prepared.dataUri, base64: prepared.base64, mimeType: 'image/jpeg' });
      setImageUri(prepared.dataUri);
      setBase64(prepared.base64);
      setImageMimeType('image/jpeg');
      setGarmentImage(null);
      setShowGarment(false);
      setRemoteImageUrl(undefined);
      setSource(fromCamera ? 'photo' : 'gallery');
      await extractAndApply(prepared.dataUri, category);
    } catch {
      Alert.alert('Fotoğraf açılamadı', 'Lütfen başka bir fotoğrafla tekrar dene.');
    } finally {
      setBusy(false);
    }
  }

  async function importRemoteImage(url: string, nextCategory: Category = category) {
    try {
      setBusy(true);
      setBusyText('Ürün görseli alınıyor…');
      const target = `${FileSystem.cacheDirectory}wardrop-product-${Date.now()}.jpg`;
      const downloaded = await FileSystem.downloadAsync(url, target);
      const prepared = await prepareImage(downloaded.uri);
      setOriginalImage({ uri: prepared.dataUri, base64: prepared.base64, mimeType: 'image/jpeg' });
      setImageUri(prepared.dataUri);
      setBase64(prepared.base64);
      setImageMimeType('image/jpeg');
      setGarmentImage(null);
      setShowGarment(false);
      setRemoteImageUrl(url);
      await extractAndApply(prepared.dataUri, nextCategory);
    } catch {
      setImageUri(url);
      setBase64(undefined);
      setImageMimeType('image/jpeg');
      setOriginalImage(null);
      setGarmentImage(null);
      setShowGarment(false);
      setRemoteImageUrl(url);
    } finally {
      setBusy(false);
    }
  }

  async function lookupBarcode(code: string) {
    const clean = code.trim();
    if (!clean) return;
    setBarcode(clean);
    setSource('barcode');
    setBusy(true);
    setBusyText('Ürün bilgisi aranıyor…');
    try {
      const product = await productFromBarcode(clean);
      if (!product) {
        Alert.alert('Barkod okundu', `Kod: ${clean}\n\nBu barkod ürün veritabanında bulunamadı. Bilgileri elle tamamlayabilirsin; barkod yine de kaydedilecek.`);
        return;
      }
      if (product.name) setName(product.name);
      if (product.brand) setBrand(product.brand);
      const inferred = product.name ? inferCategory(product.name) : undefined;
      if (inferred) setCategory(inferred);
      if (product.imageUrl) await importRemoteImage(product.imageUrl, inferred ?? category);
      Alert.alert('Ürün bulundu', 'Barkod, ürün bilgileri ve görsel aktarıldı. Kontrol edip dolabına ekleyebilirsin.');
    } finally {
      setBusy(false);
    }
  }

  function handleBarcode(code: string) {
    setScanner(false);
    void lookupBarcode(code);
  }

  async function handleLink() {
    if (!productLink.trim()) return;
    setBusy(true);
    setBusyText('Ürün bağlantısı okunuyor…');
    try {
      const product = await productFromUrl(productLink.trim());
      if (product.name) setName(product.name);
      const inferred = product.name ? inferCategory(product.name) : undefined;
      if (inferred) setCategory(inferred);
      if (product.imageUrl) await importRemoteImage(product.imageUrl, inferred ?? category);
      setSource('link');
      setLinkMode(false);
      if (!product.name && !product.imageUrl) Alert.alert('Bilgi bulunamadı', 'Bağlantıdan ürün bilgisi alınamadı. Bilgileri elle girebilirsin.');
    } catch {
      Alert.alert('Bağlantı açılamadı', 'Mağaza bu bağlantıya erişime izin vermemiş olabilir. Fotoğraf ve bilgileri elle ekleyebilirsin.');
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!name.trim()) {
      Alert.alert('Bir isim gerekli', 'Bu parçaya “Beyaz tişört” gibi bir isim ver.');
      return;
    }
    setBusy(true);
    setBusyText('Dolabına ekleniyor…');
    try {
      await addItem({
        name: name.trim(),
        brand: brand.trim(),
        category,
        color,
        is_public: isPublic,
        source,
        barcode,
        base64,
        imageMimeType,
        imageProcessed: showGarment && imageMimeType === 'image/png',
        localUri: imageUri ?? undefined,
        remoteImageUrl,
      });
      onAdded?.();
      onClose();
    } catch (error: any) {
      Alert.alert('Eklenemedi', error?.message ?? 'Lütfen tekrar dene.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.header}>
            <Pressable onPress={onClose} style={styles.headerButton}><Ionicons name="close" size={23} color={colors.ink} /></Pressable>
            <Text style={styles.title}>Dolaba parça ekle</Text>
            <Pressable onPress={save} disabled={busy} style={styles.saveTextWrap}><Text style={styles.saveText}>Kaydet</Text></Pressable>
          </View>
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 36 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.photoCard}>
              {imageUri ? <Image source={{ uri: imageUri }} style={styles.preview} resizeMode="contain" /> : (
                <View style={styles.photoPlaceholder}>
                  <View style={styles.photoIcon}><Ionicons name="camera-outline" size={29} color={colors.primary} /></View>
                  <Text style={styles.photoTitle}>Kıyafetini ekle</Text>
                  <Text style={styles.photoText}>Sade bir fon ve iyi ışık, avatar görünümünü güzelleştirir.</Text>
                </View>
              )}
              {garmentImage ? (
                <View style={styles.previewModes}>
                  <Pressable onPress={() => showImageMode(true)} style={[styles.previewMode, showGarment && styles.previewModeActive]}>
                    <Ionicons name="sparkles" size={14} color={showGarment ? colors.white : colors.primary} />
                    <Text style={[styles.previewModeText, showGarment && styles.previewModeTextActive]}>Kıyafet</Text>
                  </Pressable>
                  <Pressable onPress={() => showImageMode(false)} style={[styles.previewMode, !showGarment && styles.previewModeActive]}>
                    <Ionicons name="image-outline" size={14} color={!showGarment ? colors.white : colors.primary} />
                    <Text style={[styles.previewModeText, !showGarment && styles.previewModeTextActive]}>Orijinal</Text>
                  </Pressable>
                </View>
              ) : null}
              {showGarment ? <Text style={styles.extractedNote}>Manken ve arka plan ayıklandı; avatar üzerinde yalnızca kıyafet kullanılacak.</Text> : null}
              <View style={styles.photoActions}>
                <Button title="Fotoğraf çek" icon="camera-outline" onPress={() => pick(true)} variant="light" style={{ flex: 1 }} />
                <Button title="Galeriden seç" icon="images-outline" onPress={() => pick(false)} variant="light" style={{ flex: 1 }} />
              </View>
            </View>

            <View style={styles.quickRow}>
              <Pressable onPress={() => setScanner(true)} style={styles.quickButton}>
                <Ionicons name="barcode-outline" size={21} color={colors.primary} />
                <Text style={styles.quickText}>Barkod okut</Text>
              </Pressable>
              <Pressable onPress={() => setLinkMode((v) => !v)} style={styles.quickButton}>
                <Ionicons name="link-outline" size={21} color={colors.primary} />
                <Text style={styles.quickText}>Bağlantıdan ekle</Text>
              </Pressable>
            </View>
            {barcode ? (
              <View style={styles.barcodeBadge}>
                <Ionicons name="barcode-outline" size={17} color={colors.success} />
                <Text style={styles.barcodeBadgeText}>Okunan barkod: {barcode}</Text>
              </View>
            ) : null}
            {linkMode ? (
              <View style={styles.linkBox}>
                <TextField value={productLink} onChangeText={setProductLink} placeholder="https://magaza.com/urun…" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
                <Button title="Ürün bilgisini getir" onPress={handleLink} variant="secondary" loading={busy} />
              </View>
            ) : null}

            <View style={styles.form}>
              <TextField label="Parça adı" value={name} onChangeText={setName} placeholder="Örn. Beyaz basic tişört" />
              <TextField label="Marka (isteğe bağlı)" value={brand} onChangeText={setBrand} placeholder="Örn. Zara" />
              <View style={styles.barcodeField}>
                <TextField
                  label="Barkod (isteğe bağlı)"
                  value={barcode ?? ''}
                  onChangeText={(value) => {
                    setBarcode(value);
                    if (value.trim()) setSource('barcode');
                  }}
                  placeholder="Barkod numarası"
                  keyboardType="number-pad"
                />
                {barcode ? <Button title="Barkodu sorgula" onPress={() => lookupBarcode(barcode)} variant="secondary" icon="search-outline" /> : null}
              </View>
              <View>
                <Text style={styles.label}>Kategori</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>
                  {categories.map((item) => (
                    <Pressable key={item} onPress={() => changeCategory(item)} style={[styles.categoryChip, category === item && styles.categoryChipActive]}>
                      <Text style={[styles.categoryText, category === item && styles.categoryTextActive]}>{categoryLabels[item]}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
              <View>
                <Text style={styles.label}>Avatar rengi</Text>
                <Text style={styles.labelHelp}>Fotoğrafın üzerine renk filtresi olarak uygulanır.</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.colors}>
                  {palette.map((item) => <ColorDot key={item} color={item} selected={color === item} onPress={() => setColor(item)} />)}
                </ScrollView>
              </View>
              <View style={styles.visibilityRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.visibilityTitle}>Arkadaşlarım görebilsin</Text>
                  <Text style={styles.visibilityText}>Kapalıysa bu parça yalnızca senin dolabında görünür.</Text>
                </View>
                <Switch value={isPublic} onValueChange={setIsPublic} trackColor={{ true: colors.rose, false: colors.line }} thumbColor={colors.white} />
              </View>
            </View>
          </ScrollView>
          {busy ? (
            <View style={styles.busyOverlay}>
              <View style={styles.busyCard}><Text style={styles.busyText}>{busyText || 'Hazırlanıyor…'}</Text></View>
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </SafeAreaView>
      <BarcodeScanner visible={scanner} onClose={() => setScanner(false)} onScanned={handleBarcode} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 60, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.line },
  headerButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  saveTextWrap: { minWidth: 54, alignItems: 'flex-end' },
  saveText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.primary },
  content: { padding: spacing.md, gap: 16 },
  photoCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 10, borderWidth: 1, borderColor: colors.line },
  preview: { width: '100%', height: 310, borderRadius: radius.md, backgroundColor: colors.surfaceWarm },
  photoPlaceholder: { height: 250, alignItems: 'center', justifyContent: 'center', padding: 30, backgroundColor: colors.surfaceWarm, borderRadius: radius.md },
  photoIcon: { width: 60, height: 60, borderRadius: 22, backgroundColor: colors.blush, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  photoTitle: { fontFamily: fonts.semibold, fontSize: 17, color: colors.ink },
  photoText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted, textAlign: 'center', marginTop: 6 },
  extractedNote: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16, color: colors.success, marginTop: 8, marginHorizontal: 4 },
  previewModes: { flexDirection: 'row', gap: 8, marginTop: 10 },
  previewMode: { flex: 1, minHeight: 38, borderRadius: radius.full, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  previewModeActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  previewModeText: { fontFamily: fonts.medium, fontSize: 12, color: colors.primary },
  previewModeTextActive: { color: colors.white },
  photoActions: { flexDirection: 'row', gap: 9, marginTop: 10 },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 13, backgroundColor: colors.blush, borderRadius: radius.md },
  quickText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.primaryDark },
  barcodeBadge: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.md, backgroundColor: '#EDF5EF' },
  barcodeBadgeText: { fontFamily: fonts.medium, fontSize: 12, color: colors.success },
  linkBox: { gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  barcodeField: { gap: 10 },
  form: { gap: 18 },
  label: { fontFamily: fonts.medium, color: colors.ink, fontSize: 13, marginLeft: 3, marginBottom: 8 },
  labelHelp: { fontFamily: fonts.regular, fontSize: 11, color: colors.muted, marginLeft: 3, marginTop: -5, marginBottom: 10 },
  categories: { gap: 8, paddingRight: 20 },
  categoryChip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  categoryChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  categoryText: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted },
  categoryTextActive: { color: colors.white },
  colors: { gap: 12, paddingVertical: 4, paddingHorizontal: 2 },
  visibilityRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: radius.md, padding: 15, borderWidth: 1, borderColor: colors.line },
  visibilityTitle: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  visibilityText: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16, color: colors.muted, marginTop: 3 },
  busyOverlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(250,247,246,0.72)', alignItems: 'center', justifyContent: 'center' },
  busyCard: { backgroundColor: colors.ink, paddingHorizontal: 22, paddingVertical: 16, borderRadius: radius.md },
  busyText: { color: colors.white, fontFamily: fonts.medium, fontSize: 13 },
});