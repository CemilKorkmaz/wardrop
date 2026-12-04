import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Asset } from 'expo-asset';
import * as MediaLibrary from 'expo-media-library';
import { composeOutfit, isTryOnAvailable, type TryOnView } from 'wardrop-tryon';
import type { AvatarGender, LookItem } from '@/types';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, fonts, radius, spacing } from '@/theme';

const MANNEQUINS: Record<AvatarGender, Record<TryOnView, number>> = {
  female: {
    front: require('@/assets/mannequin/female_front.png'),
    back: require('@/assets/mannequin/female_back.png'),
  },
  male: {
    front: require('@/assets/mannequin/male_front.png'),
    back: require('@/assets/mannequin/male_back.png'),
  },
};

const SUPPORTED = new Set(['top', 'bottom', 'dress', 'outerwear']);

async function mannequinUri(gender: AvatarGender, view: TryOnView) {
  try {
    const asset = Asset.fromModule(MANNEQUINS[gender][view]);
    if (!asset.localUri) {
      try {
        await asset.downloadAsync();
      } catch {
        // Native taraf gender/view ile kendi gömülü manken yedeğini kullanır.
      }
    }
    return asset.localUri ?? asset.uri ?? '';
  } catch {
    // Release asset çözümlemesi başarısız olsa bile native modül kendi
    // paketindeki mankeni kullanabilsin.
    return '';
  }
}

export default function TryOn2D({
  look,
  gender,
  style,
}: {
  look: LookItem[];
  gender: AvatarGender;
  style?: StyleProp<ViewStyle>;
}) {
  const [view, setView] = useState<TryOnView>('front');
  const [resultUri, setResultUri] = useState<string | null>(null);
  const [resultVisible, setResultVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const baseSource = MANNEQUINS[gender][view];
  const supported = useMemo(() => look.filter((item) => SUPPORTED.has(item.category) && !!item.image_url), [look]);
  const lookKey = look.map((item) => item.id).join('|');

  useEffect(() => {
    setResultUri(null);
    setResultVisible(false);
    setError(null);
  }, [lookKey, gender, view]);

  async function run() {
    if (!isTryOnAvailable) {
      const message = '2D giydirme için Wardrop development build gerekli. Expo Go bu native AI modülünü çalıştıramaz.';
      setError(message);
      Alert.alert('Geliştirme sürümü gerekli', message);
      return;
    }
    if (!supported.length) {
      Alert.alert('Parça seç', '2D giydirme için en az bir üst, alt, elbise veya dış giyim parçası seç.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const uri = await mannequinUri(gender, view);
      const result = await composeOutfit({
        mannequinUri: uri,
        gender,
        view,
        garments: supported.map((item) => ({ uri: item.image_url as string, category: item.category as any })),
      });
      setResultUri(result.uri);
      setResultVisible(true);
    } catch (e: any) {
      const message = e?.message ?? 'Kıyafet mankene uygulanamadı. Başka bir fotoğrafla tekrar dene.';
      setError(message);
      Alert.alert('Giydirme tamamlanamadı', message);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!resultUri) return;
    setSaving(true);
    try {
      // Android 13+ MediaStore'a görsel eklemek için depolama/müzik izni
      // istemez. Eski Android sürümlerinde yalnızca yazma izni iste; böylece
      // kullanıcıdan gereksiz yere müzik veya tüm galeri erişimi istenmez.
      const needsLegacyPermission = Platform.OS !== 'android' || Number(Platform.Version) < 33;
      if (needsLegacyPermission) {
        const permission = await MediaLibrary.requestPermissionsAsync(true);
        if (!permission.granted) {
          Alert.alert('İzin gerekli', 'Sonucu galerine kaydetmek için fotoğraf ekleme izni vermelisin.');
          return;
        }
      }
      await MediaLibrary.saveToLibraryAsync(resultUri);
      Alert.alert('Kaydedildi', 'Giydirilmiş manken fotoğraf galerine kaydedildi.');
    } catch (error: any) {
      const detail = typeof error?.message === 'string' ? `\n${error.message}` : '';
      Alert.alert('Kaydedilemedi', `Sonuç galeriye kaydedilemedi. Lütfen tekrar dene.${detail}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.stage}>
        <Image source={resultUri ? { uri: resultUri } : baseSource} style={styles.image} resizeMode="contain" />
        <View style={styles.badge}>
          <Ionicons name="sparkles-outline" size={12} color={colors.white} />
          <Text style={styles.badgeText}>2D · cihaz üzerinde AI</Text>
        </View>
        {busy ? (
          <View style={styles.busyOverlay}>
            <ActivityIndicator color={colors.white} />
            <Text style={styles.busyText}>Kıyafet ayıklanıyor, mankene uyarlanıyor…</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.viewRow}>
        {(['front', 'back'] as TryOnView[]).map((key) => (
          <Pressable key={key} onPress={() => setView(key)} style={[styles.viewButton, view === key && styles.viewButtonActive]}>
            <Text style={[styles.viewText, view === key && styles.viewTextActive]}>{key === 'front' ? 'Ön' : 'Arka'}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.actions}>
        <Pressable onPress={() => void run()} disabled={busy} style={[styles.primaryButton, busy && styles.disabled]}>
          {busy ? <ActivityIndicator size="small" color={colors.white} /> : <Ionicons name="body-outline" size={17} color={colors.white} />}
          <Text style={styles.primaryText}>{resultUri ? 'Yeniden giydir' : '2D giydir'}</Text>
        </Pressable>
        {resultUri ? (
          <Pressable onPress={() => void save()} disabled={saving} style={styles.secondaryButton}>
            {saving ? <ActivityIndicator size="small" color={colors.primary} /> : <Ionicons name="download-outline" size={17} color={colors.primary} />}
            <Text style={styles.secondaryText}>Kaydet</Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.hint}>
        {error ?? (isTryOnAvailable
          ? 'Kıyafet fotoğrafındaki giysi yapay zekâ ile ayrılır, OpenCV ile mankenin vücut hatlarına göre bükülür.'
          : 'Bu özellik Expo Go’da çalışmaz; development build ile aç.')}
      </Text>

      <Modal visible={resultVisible && !!resultUri} animationType="slide" onRequestClose={() => setResultVisible(false)}>
        <SafeAreaView style={styles.resultScreen} edges={['top', 'bottom', 'left', 'right']}>
          <View style={styles.resultHeader}>
            <Pressable onPress={() => setResultVisible(false)} style={styles.resultHeaderButton}>
              <Ionicons name="close" size={23} color={colors.white} />
            </Pressable>
            <Text style={styles.resultTitle}>Giydirme sonucu</Text>
            <View style={styles.resultHeaderButton} />
          </View>
          <View style={styles.resultStage}>
            {resultUri ? <Image source={{ uri: resultUri }} style={styles.resultImage} resizeMode="contain" /> : null}
          </View>
          <View style={styles.resultFooter}>
            <Text style={styles.resultNote}>Giysi, cihaz üzerindeki yapay zekâ ve OpenCV ile 2D mankene uygulandı.</Text>
            <Pressable onPress={() => void save()} disabled={saving} style={styles.resultSaveButton}>
              {saving ? <ActivityIndicator size="small" color={colors.white} /> : <Ionicons name="download-outline" size={19} color={colors.white} />}
              <Text style={styles.resultSaveText}>Galeriye kaydet</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  stage: {
    width: '100%',
    aspectRatio: 0.58,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceWarm,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: { width: '100%', height: '100%' },
  badge: {
    position: 'absolute', left: 10, top: 10,
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 9, paddingVertical: 6,
    borderRadius: radius.full, backgroundColor: 'rgba(48,35,41,0.74)',
  },
  badgeText: { fontFamily: fonts.medium, fontSize: 10, color: colors.white },
  busyOverlay: {
    position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
    backgroundColor: 'rgba(48,35,41,0.66)',
    alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24,
  },
  busyText: { fontFamily: fonts.medium, fontSize: 13, color: colors.white, textAlign: 'center', lineHeight: 19 },
  viewRow: { flexDirection: 'row', gap: 7 },
  viewButton: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.full, backgroundColor: colors.blush },
  viewButtonActive: { backgroundColor: colors.primary },
  viewText: { fontFamily: fonts.medium, fontSize: 12, color: colors.primary },
  viewTextActive: { color: colors.white },
  actions: { flexDirection: 'row', gap: 8 },
  primaryButton: {
    flex: 1, minHeight: 44, borderRadius: radius.full, backgroundColor: colors.primary,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
  },
  primaryText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.white },
  secondaryButton: {
    minWidth: 104, minHeight: 44, borderRadius: radius.full, borderWidth: 1, borderColor: colors.primary,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.surface,
  },
  secondaryText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.primary },
  disabled: { opacity: 0.65 },
  hint: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 17, color: colors.muted, textAlign: 'center', paddingHorizontal: 8 },
  resultScreen: { flex: 1, backgroundColor: '#211A1D' },
  resultHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10 },
  resultHeaderButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  resultTitle: { fontFamily: fonts.semibold, fontSize: 16, color: colors.white },
  resultStage: { flex: 1, marginHorizontal: 12, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#F4EEEB' },
  resultImage: { width: '100%', height: '100%' },
  resultFooter: { padding: 18, gap: 13 },
  resultNote: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: 'rgba(255,255,255,0.72)', textAlign: 'center' },
  resultSaveButton: { minHeight: 50, borderRadius: radius.full, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  resultSaveText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.white },
});
