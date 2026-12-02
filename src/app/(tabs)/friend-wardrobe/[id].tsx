import { useWardrobe } from '@/context/WardrobeContext';
import { Button, ItemCard, SectionTitle } from '@/components/ui';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { colors, fonts, radius, spacing } from '@/theme';
import type { Profile, WardrobeItem } from '@/types';

export default function FriendWardrobeScreen() {
  const wardrobe = useWardrobe();
  const params = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<{ profile: Profile | null; items: WardrobeItem[] }>({ profile: null, items: [] });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    wardrobe
      .getFriendWardrobe(params.id)
      .then((next) => setData(next))
      .catch(() => setData({ profile: null, items: [] }))
      .finally(() => setLoading(false));
  }, [params.id, wardrobe]);

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 100 }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <View style={[styles.avatarDot, { backgroundColor: data.profile?.avatar_color ?? colors.blush }]} />
        <View>
          <Text style={styles.name}>{data.profile?.display_name || 'Arkadaş'}</Text>
          <Text style={styles.handle}>@{data.profile?.username}</Text>
          <Text style={styles.badge}>Genel dolap · {data.items.length} parça</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.loading}><Text style={styles.loadingText}>Dolabı yükleniyor…</Text></View>
      ) : data.items.length === 0 ? (
        <EmptyBlock icon="bag-handle-outline" text="Bu arkadaş şu anda genel olarak paylaştığı parça yok." />
      ) : (
        <>
          <SectionTitle title={`Parçalar (${data.items.length})`} />
          <FlatList
            data={data.items}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: spacing.md }}
            renderItem={({ item }) => (
              <Pressable style={styles.itemRow}>
                <ItemCardFriend item={item} />
                <View style={styles.itemActions}>
                  <Button title="Dene" onPress={() => tryOn(item)} variant="secondary" style={styles.tryButton} />
                  <Button title="İste" onPress={() => requestBorrow(item)} variant="ghost" style={styles.borrowButton} />
                </View>
              </Pressable>
            )}
          />
        </>
      )}

      <View style={{ height: 20 }} />
    </ScrollView>
  );

  function tryOn(item: WardrobeItem) {
    const friendId = data.profile?.id;
    if (!friendId) return;
    router.replace(`/(tabs)/studio?friendId=${friendId}`);
  }

  async function requestBorrow(item: WardrobeItem) {
    await Alert.prompt(
      'Ödünç iste',
      `${data.profile?.display_name}'a “${item.name}” parçasını ödünç dilebilirsin. İstemini yaz:`,
      [
        { text: 'İptal', style: 'cancel' },
        { text: 'İste', style: 'default', onPress: (value: string) => sendRequest(value) },
      ],
      'plain-text'
    );
    async function sendRequest(message: string) {
      try {
        await wardrobe.requestBorrow(item, message || 'Bu parçayı kullanmak isterim, rica ederim.');
        Alert.alert('Gönderildi', 'İsteğin arkadaşına iletildi.');
      } catch (error: any) {
        Alert.alert('Gönderilemedi', error?.message ?? 'Lütfen tekrar dene.');
      }
    }
  }
}

function ItemCardFriend({ item }: { item: WardrobeItem }) {
  return (
    <View style={styles.itemCard}>
      {item.image_url ? (
        <Image source={{ uri: item.image_url }} style={styles.itemImage} resizeMode="cover" />
      ) : (
        <View style={[styles.itemImage, { backgroundColor: item.color || colors.blush }]}>
          <Ionicons name="shirt-outline" size={24} color="rgba(48,35,41,0.4)" />
        </View>
      )}
      {item.owner_name ? <View style={styles.ownerBadge}><Text style={styles.ownerBadgeText}>{item.owner_name}</Text></View> : null}
    </View>
  );
}

function EmptyBlock({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={26} color={colors.muted} />
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarDot: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: fonts.display, fontSize: 21, color: colors.ink },
  handle: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
  badge: { fontFamily: fonts.regular, fontSize: 12, color: colors.primary, marginTop: 2 },
  loading: { paddingVertical: 40, alignItems: 'center' },
  loadingText: { color: colors.muted, fontFamily: fonts.medium, fontSize: 13 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  itemCard: { width: 74, height: 86, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceWarm, borderWidth: 1, borderColor: colors.line },
  itemImage: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  ownerBadge: { position: 'absolute', left: 6, bottom: 6, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 9, paddingHorizontal: 6, paddingVertical: 3 },
  ownerBadgeText: { fontFamily: fonts.medium, fontSize: 8, color: colors.primaryDark },
  itemActions: { flex: 1, flexDirection: 'row', gap: 6 },
  tryButton: { flex: 1, paddingHorizontal: 10, minHeight: 34, borderRadius: radius.full },
  borrowButton: { flex: 1, paddingHorizontal: 10, minHeight: 34, borderRadius: radius.full },
  empty: { alignItems: 'center', paddingVertical: 44 },
  emptyText: { color: colors.muted, fontFamily: fonts.medium, fontSize: 13 },
});
