import { useWardrobe, toLookItem } from '@/context/WardrobeContext';
import { Button, SectionTitle, TextField } from '@/components/ui';
import Avatar3D from '@/components/Avatar3D';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { colors, fonts, radius, spacing } from '@/theme';
import { extractGarmentImage } from '@/lib/garment';
import type { AvatarModel, LookItem, WardrobeItem } from '@/types';

const MODES: { key: 'own' | 'friend'; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'own', label: 'Dolabım', icon: 'bag-handle-outline' },
  { key: 'friend', label: 'Arkadaşların dolabı', icon: 'people-outline' },
];

const CATEGORY_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  top: 'shirt-outline',
  bottom: 'resize-outline',
  dress: 'woman-outline',
  outerwear: 'layers-outline',
  shoes: 'footsteps-outline',
  bag: 'bag-handle-outline',
  accessory: 'diamond-outline',
};

export default function StudioScreen() {
  const wardrobe = useWardrobe();
  const { items, friends, profile, avatarGender, setAvatarGender } = wardrobe;
  const saveOutfit = wardrobe.saveOutfit;
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'own' | 'friend'>('own');
  const [avatarModel, setAvatarModel] = useState<AvatarModel>(avatarGender);
  const [friendId, setFriendId] = useState<string | null>(null);
  const [friendItems, setFriendItems] = useState<WardrobeItem[]>([]);
  const [friendLoading, setFriendLoading] = useState(false);
  const [look, setLook] = useState<LookItem[]>([]);
  const [processingItemId, setProcessingItemId] = useState<string | null>(null);
  const processedCache = useRef(new Map<string, string>());
  const [outfitName, setOutfitName] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [saving, setSaving] = useState(false);
  const params = useLocalSearchParams<{ friendId?: string }>();

  async function loadFriend(id: string) {
    setFriendId(id);
    setFriendLoading(true);
    try {
      const { items } = await wardrobe.getFriendWardrobe(id);
      setFriendItems(items);
    } catch {
      setFriendItems([]);
    } finally {
      setFriendLoading(false);
    }
  }

  function switchMode(key: 'own' | 'friend') {
    setMode(key);
    setFriendId(null);
    setFriendItems([]);
  }

  useEffect(() => {
    setAvatarModel(avatarGender);
  }, [avatarGender]);

  function selectAvatarModel(next: AvatarModel) {
    setAvatarModel(next);
    if (next !== 'mannequin') void setAvatarGender(next);
  }

  function inLook(id: string) {
    return look.some((item) => item.id === id);
  }

  async function toggle(item: WardrobeItem, fromFriend: boolean) {
    if (inLook(item.id)) {
      setLook((current) => current.filter((i) => i.id !== item.id));
      return;
    }

    let imageUrl = item.image_url;
    let imageProcessed = item.image_processed;
    if (imageUrl && !imageProcessed) {
      const cached = processedCache.current.get(item.id);
      if (cached) {
        imageUrl = cached;
        imageProcessed = true;
      } else {
        setProcessingItemId(item.id);
        try {
          const result = await extractGarmentImage(imageUrl, item.category);
          if (result) {
            imageUrl = result.dataUri;
            imageProcessed = true;
            processedCache.current.set(item.id, result.dataUri);
          }
        } catch {
          // Ayıklama başarısız olursa orijinal görselle devam et.
        } finally {
          setProcessingItemId(null);
        }
      }
    }

    setLook((current) => {
      if (current.some((lookItem) => lookItem.id === item.id)) return current;
      return [
        ...current,
        toLookItem({
          ...item,
          image_url: imageUrl,
          image_processed: imageProcessed,
          owner_name: fromFriend ? item.owner_name : undefined,
        }),
      ];
    });
  }

  async function save() {
    if (!look.length) {
      Alert.alert('Kombin boş', 'En az bir parça seç.');
      return;
    }
    if (!outfitName.trim()) {
      Alert.alert('İsim ver', 'Kombinine bir isim ver (örn. “Ofise pistachio”).');
      return;
    }
    setSaving(true);
    try {
      await saveOutfit(outfitName.trim(), look, isPublic);
      setLook([]);
      setOutfitName('');
      Alert.alert('Kaydedildi', 'Kombin profiline eklendi.');
    } catch (error: any) {
      Alert.alert('Kaydedilemedi', error?.message ?? 'Lütfen tekrar dene.');
    } finally {
      setSaving(false);
    }
  }

  const currentItems = mode === 'friend' ? friendItems : items;
  const isLoading = mode === 'friend' ? friendLoading : false;

  useEffect(() => {
    if (params.friendId && mode !== 'friend') {
      setMode('friend');
      loadFriend(params.friendId);
    }
  }, [params.friendId, mode]);

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 100 }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <Text style={styles.title}>Stüdyo</Text>
        <Text style={styles.subtitle}>Avatarında kıyafetleri dene ve kaydet</Text>
      </View>

      <View style={styles.modeWrap}>
        {MODES.map((m) => (
          <Pressable key={m.key} onPress={() => switchMode(m.key)} style={[styles.modeButton, mode === m.key && styles.modeButtonActive]}>
            <Ionicons name={m.icon} size={18} color={mode === m.key ? colors.white : colors.muted} />
            <Text style={[styles.modeText, mode === m.key && styles.modeTextActive]}>{m.label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.avatarPicker}>
        <View>
          <Text style={styles.avatarPickerTitle}>Avatarını seç</Text>
          <Text style={styles.avatarPickerText}>Kıyafetleri kadın, erkek veya nötr manken görünümünde dene.</Text>
        </View>
        <View style={styles.genderRow}>
          {([['female', 'Kadın', 'woman-outline'], ['male', 'Erkek', 'man-outline'], ['mannequin', 'Manken', 'body-outline']] as [AvatarModel, string, keyof typeof Ionicons.glyphMap][]).map(([model, label, icon]) => (
            <Pressable
              key={model}
              onPress={() => selectAvatarModel(model)}
              style={[styles.genderButton, avatarModel === model && styles.genderButtonActive]}
            >
              <Ionicons name={icon} size={17} color={avatarModel === model ? colors.white : colors.primary} />
              <Text style={[styles.genderText, avatarModel === model && styles.genderTextActive]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {mode === 'friend' ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Arkadaş seç</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.friendsRow}>
            {friends.map((f) => (
              <Pressable key={f.id} onPress={() => loadFriend(f.id)} style={[styles.friendChip, friendId === f.id && styles.friendChipActive]}>
                <View style={[styles.friendDot, { backgroundColor: f.avatar_color }]} />
                <Text style={[styles.friendChipText, friendId === f.id && styles.friendChipTextActive]}>{f.display_name}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {friendLoading ? (
            <View style={styles.loading}><Text style={styles.loadingText}>Dolabı yükleniyor…</Text></View>
          ) : friendItems.length === 0 ? (
            <Text style={styles.emptyText}>Seçilen arkadaşın genel olarak paylaştığı parça yok.</Text>
          ) : (
            <>
              <SectionTitle title={`Arkadaşın parçaları (${friendItems.length})`} />
              <FlatList<WardrobeItem>
                data={friendItems}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: 10 }}
                renderItem={({ item }) => (
                  <Pressable onPress={() => toggle(item, true)} style={styles.itemWrap}>
                    <ItemCardFriend item={item} selected={inLook(item.id)} processing={processingItemId === item.id} />
                  </Pressable>
                )}
              />
            </>
          )}
        </View>
      ) : (
        <>
          <SectionTitle title={`Parçalar (${currentItems.length})`} />
          <FlatList<WardrobeItem>
            data={currentItems}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: 10 }}
            renderItem={({ item }) => (
              <Pressable onPress={() => toggle(item, false)} style={styles.itemWrap}>
                <ItemCardFriend item={item} selected={inLook(item.id)} processing={processingItemId === item.id} />
              </Pressable>
            )}
          />
        </>
      )}

      {look.length > 0 ? (
        <View style={styles.lookCard}>
          <SectionTitle title="Avatarında canlandır" />
          <View style={styles.avatarWrap}>
            <Avatar3D look={look} avatarColor={profile?.avatar_color ?? '#D7A69E'} gender={avatarGender} model={avatarModel} style={styles.avatar} />
          </View>
          <View style={styles.lookChips}>
            {look.map((item) => (
              <Pressable key={item.id} onPress={() => setLook(look.filter((i) => i.id !== item.id))} style={styles.lookChip}>
                <Ionicons name={CATEGORY_ICONS[item.category]} size={14} color={colors.white} />
                <Text numberOfLines={1} style={styles.lookChipText}>{item.name}</Text>
                <Ionicons name="close-outline" size={14} color={colors.white} style={{ marginLeft: 6 }} />
              </Pressable>
            ))}
          </View>
          <View style={styles.saveForm}>
            <TextField
              label="Kombin adı"
              value={outfitName}
              onChangeText={setOutfitName}
              placeholder="Örn. Ofise pistachio"
              maxLength={60}
              returnKeyType="done"
            />
            <View style={styles.visibilityRow}>
              <Switch value={isPublic} onValueChange={setIsPublic} trackColor={{ true: colors.rose, false: colors.line }} thumbColor={colors.white} />
              <Text style={styles.visibilityText}>Kayıtlı kombinleri genel görünür yap</Text>
            </View>
            <Button title="Kombini kaydet" onPress={save} loading={saving} icon="bookmark-outline" style={styles.saveButton} />
          </View>
        </View>
      ) : null}

      <View style={{ height: 20 }} />
    </ScrollView>
  );
}

function ItemCardFriend({ item, selected, processing }: { item: WardrobeItem; selected?: boolean; processing?: boolean }) {
  return (
    <View style={styles.itemCardWrap}>
      <View style={[styles.itemImageWrap, selected && styles.itemImageSelected]}>
        {item.image_url ? (
          <Image source={{ uri: item.image_url }} style={styles.itemImage} resizeMode="cover" />
        ) : (
          <View style={[styles.itemImage, { backgroundColor: item.color || colors.blush }]}>
            <Ionicons name="shirt-outline" size={22} color="rgba(48,35,41,0.4)" />
          </View>
        )}
        {processing ? (
          <View style={styles.processingBadge}><ActivityIndicator size="small" color={colors.white} /></View>
        ) : selected ? <View style={styles.selectedBadge}><Ionicons name="checkmark" size={14} color={colors.white} /></View> : null}
        {item.owner_name ? <View style={styles.ownerBadge}><Text style={styles.ownerBadgeText}>{item.owner_name}</Text></View> : null}
      </View>
      <Text numberOfLines={1} style={styles.itemName}>{item.name}</Text>
      <Text numberOfLines={1} style={styles.itemSub}>{item.brand || ''}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: 16 },
  headerRow: { gap: 6 },
  title: { fontFamily: fonts.display, fontSize: 26, color: colors.ink, letterSpacing: -0.5 },
  subtitle: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  modeWrap: { flexDirection: 'row', gap: 8 },
  modeButton: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  modeButtonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  modeText: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
  modeTextActive: { color: colors.white },
  avatarPicker: { gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  avatarPickerTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  avatarPickerText: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16, color: colors.muted, marginTop: 3 },
  genderRow: { flexDirection: 'row', gap: 7 },
  genderButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 9, borderRadius: radius.full, backgroundColor: colors.blush },
  genderButtonActive: { backgroundColor: colors.primary },
  genderText: { fontFamily: fonts.medium, fontSize: 12, color: colors.primary },
  genderTextActive: { color: colors.white },
  section: { gap: 10 },
  sectionTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  friendsRow: { gap: 9, paddingRight: 10 },
  friendChip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  friendChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  friendDot: { width: 10, height: 10, borderRadius: 5 },
  friendChipText: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
  friendChipTextActive: { color: colors.white },
  loading: { paddingVertical: 24, alignItems: 'center' },
  loadingText: { color: colors.muted, fontFamily: fonts.medium, fontSize: 13 },
  emptyText: { color: colors.muted, fontFamily: fonts.regular, fontSize: 13, textAlign: 'center', paddingVertical: 30 },
  itemWrap: { marginBottom: 11 },
  itemCardWrap: { width: 150 },
  itemImageWrap: { aspectRatio: 0.86, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceWarm, borderWidth: 1, borderColor: colors.line },
  itemImageSelected: { borderColor: colors.primary, borderWidth: 2 },
  itemImage: { width: '100%', height: '100%' },
  selectedBadge: { position: 'absolute', right: 8, top: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  processingBadge: { position: 'absolute', right: 8, top: 8, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  ownerBadge: { position: 'absolute', left: 7, bottom: 7, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 4 },
  ownerBadgeText: { fontFamily: fonts.medium, fontSize: 9, color: colors.primaryDark },
  itemName: { fontFamily: fonts.semibold, fontSize: 12, color: colors.ink, marginTop: 8 },
  itemSub: { fontFamily: fonts.regular, fontSize: 10, color: colors.muted, marginTop: 2 },
  lookCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.line },
  avatarWrap: { alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 300, height: 460, marginVertical: 10 },
  lookChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  lookChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 8, borderRadius: radius.full, backgroundColor: colors.blush },
  lookChipText: { fontFamily: fonts.medium, fontSize: 12, color: colors.primaryDark },
  saveForm: { gap: 14, marginTop: 16 },
  label: { fontFamily: fonts.medium, color: colors.ink, fontSize: 13 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { fontFamily: fonts.regular, fontSize: 15, color: colors.muted, flex: 1, minHeight: 48, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface },
  editName: { padding: 8 },
  visibilityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  visibilityText: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted, flex: 1, marginLeft: 10 },
  saveButton: { borderRadius: radius.full },
});