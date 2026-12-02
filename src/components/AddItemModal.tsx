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
import { productFromBarcode, productFromUrl } from '../lib/products';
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
      setImageUri(prepared.dataUri);
      setBase64(prepared.base64);
      setRemoteImageUrl(undefined);
      setSource(fromCamera ? 'photo' : 'gallery');
    } catch {
      Alert.alert('Fotoğraf açılamadı', 'Lütfen başka bir fotoğrafla tekrar dene.');
    } finally {
      setBusy(false);
    }
  }

  async function importRemoteImage(url: string) {
    try {
      setBusy(true);
      setBusyText('Ürün görseli alınıyor…');
      const target = `${FileSystem.cacheDirectory}wardrop-product-${Date.now()}.jpg`;
      const downloaded = await FileSystem.downloadAsync(url, target);
      const prepared = await prepareImage(downloaded.uri);
      setImageUri(prepared.dataUri);
      setBase64(prepared.base64);
      setRemoteImageUrl(url);
    } catch {
      setImageUri(url);
      setRemoteImageUrl(url);
    } finally {
      setBusy(false);
    }
  }

  async function handleBarcode(code: string) {
    setScanner(false);
    setBarcode(code);
    setSource('barcode');
    setBusy(true);
    setBusyText('Ürün bilgisi aranıyor…');
    const product = await productFromBarcode(code);
    setBusy(false);
    if (!product) {
      Alert.alert('Barkod okundu', 'Bu barkod ürün veritabanında bulunamadı. Bilgileri elle tamamlayabilirsin; barkod yine de kaydedilecek.');
      return;
    }
    if (product.name) setName(product.name);
    if (product.brand) setBrand(product.brand);
    if (product.imageUrl) await importRemoteImage(product.imageUrl);
    Alert.alert('Ürün bulundu', 'Bilgileri kontrol edip dolabına ekleyebilirsin.');
  }

  async function handleLink() {
    if (!productLink.trim()) return;
    setBusy(true);
    setBusyText('Ürün bağlantısı okunuyor…');
    try {
      const product = await productFromUrl(productLink.trim());
      if (product.name) setName(product.name);
      if (product.imageUrl) await importRemoteImage(product.imageUrl);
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
              {imageUri ? <Image source={{ uri: imageUri }} style={styles.preview} resizeMode="cover" /> : (
                <View style={styles.photoPlaceholder}>
                  <View style={styles.photoIcon}><Ionicons name="camera-outline" size={29} color={colors.primary} /></View>
                  <Text style={styles.photoTitle}>Kıyafetini ekle</Text>
                  <Text style={styles.photoText}>Sade bir fon ve iyi ışık, avatar görünümünü güzelleştirir.</Text>
                </View>
              )}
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
            {linkMode ? (
              <View style={styles.linkBox}>
                <TextField value={productLink} onChangeText={setProductLink} placeholder="https://magaza.com/urun…" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
                <Button title="Ürün bilgisini getir" onPress={handleLink} variant="secondary" loading={busy} />
              </View>
            ) : null}

            <View style={styles.form}>
              <TextField label="Parça adı" value={name} onChangeText={setName} placeholder="Örn. Beyaz basic tişört" />
              <TextField label="Marka (isteğe bağlı)" value={brand} onChangeText={setBrand} placeholder="Örn. Zara" />
              <View>
                <Text style={styles.label}>Kategori</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>
                  {categories.map((item) => (
                    <Pressable key={item} onPress={() => setCategory(item)} style={[styles.categoryChip, category === item && styles.categoryChipActive]}>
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
  photoActions: { flexDirection: 'row', gap: 9, marginTop: 10 },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 13, backgroundColor: colors.blush, borderRadius: radius.md },
  quickText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.primaryDark },
  linkBox: { gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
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