import { useWardrobe } from '@/context/WardrobeContext';
import { Button, SectionTitle, TextField } from '@/components/ui';
import ProfileAvatar from '@/components/ProfileAvatar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { colors, fonts, radius, spacing } from '@/theme';
import type { Profile, WardrobeItem } from '@/types';

export default function FriendWardrobeScreen() {
  const { authReady, session, isGuest, getFriendWardrobe, requestBorrow } = useWardrobe();
  const params = useLocalSearchParams<{ id: string }>();
  const friendId = Array.isArray(params.id) ? params.id[0] : params.id;
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<{ profile: Profile | null; items: WardrobeItem[] }>({ profile: null, items: [] });
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [borrowItem, setBorrowItem] = useState<WardrobeItem | null>(null);
  const [borrowMessage, setBorrowMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (!authReady) return;
    if (!friendId) {
      setLoading(false);
      return;
    }
    if (!session && !isGuest) {
      setLoading(false);
      setAuthRequired(true);
      return;
    }
    setAuthRequired(false);
    setLoading(true);
    getFriendWardrobe(friendId)
      .then((next) => { if (mounted) setData(next); })
      .catch(() => { if (mounted) setData({ profile: null, items: [] }); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [friendId, authReady, session, isGuest]);

  function tryOn() {
    if (!data.profile) return;
    router.push(`/(tabs)/studio?friendId=${data.profile.id}`);
  }

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/wardrobe');
  }

  async function goToSignIn() {
    if (friendId) await AsyncStorage.setItem('wardrop_pending_route', `/friend/${friendId}`);
    router.replace('/');
  }

  async function sendBorrowRequest() {
    if (!borrowItem) return;
    setSending(true);
    try {
      await requestBorrow(borrowItem, borrowMessage.trim() || 'Bu parçayı kullanmak isterim, rica ederim.');
      setBorrowItem(null);
      setBorrowMessage('');
      Alert.alert('Gönderildi', 'Ödünç isteğin arkadaşına iletildi.');
    } catch (error: any) {
      Alert.alert('Gönderilemedi', error?.message ?? 'Lütfen tekrar dene.');
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <Pressable onPress={goBack} style={styles.backButton} hitSlop={8}>
            <Ionicons name="arrow-back" size={22} color={colors.ink} />
          </Pressable>
          <Text style={styles.topTitle}>Arkadaş dolabı</Text>
          <View style={{ width: 42 }} />
        </View>

        <View style={styles.header}>
          <ProfileAvatar uri={data.profile?.avatar_url} color={data.profile?.avatar_color} name={data.profile?.display_name} size={62} />
          <View style={styles.headerText}>
            <Text numberOfLines={1} style={styles.name}>{data.profile?.display_name || 'Arkadaş'}</Text>
            <Text numberOfLines={1} style={styles.handle}>{data.profile?.username ? `@${data.profile.username}` : 'Profil bulunamadı'}</Text>
            <Text style={styles.badge}>Genel dolap · {data.items.length} parça</Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.loadingText}>Dolabı yükleniyor…</Text>
          </View>
        ) : authRequired ? (
          <View style={styles.empty}>
            <Ionicons name="lock-closed-outline" size={28} color={colors.muted} />
            <Text style={styles.emptyText}>Bu dolabı görmek için Wardrop hesabınla giriş yapmalısın.</Text>
            <Button title="Giriş yap veya hesap oluştur" onPress={goToSignIn} variant="secondary" style={{ marginTop: 8 }} />
          </View>
        ) : !data.profile ? (
          <EmptyBlock icon="person-outline" text="Bu dolabın sahibi bulunamadı. Bağlantı eski veya hatalı olabilir." />
        ) : data.items.length === 0 ? (
          <EmptyBlock icon="bag-handle-outline" text="Bu dolapta şu anda genel olarak paylaşılan parça yok." />
        ) : (
          <>
            <SectionTitle title={`Parçalar (${data.items.length})`} />
            <FlatList
              data={data.items}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ paddingHorizontal: spacing.md }}
              renderItem={({ item }) => (
                <View style={styles.itemRow}>
                  <View style={styles.itemCard}>
                    {item.image_url ? (
                      <Image source={{ uri: item.image_url }} style={styles.itemImage} resizeMode="cover" />
                    ) : (
                      <View style={[styles.itemImage, { backgroundColor: item.color || colors.blush }]}>
                        <Ionicons name="shirt-outline" size={24} color="rgba(48,35,41,0.4)" />
                      </View>
                    )}
                  </View>
                  <View style={styles.itemInfo}>
                    <Text numberOfLines={1} style={styles.itemName}>{item.name}</Text>
                    <Text numberOfLines={1} style={styles.itemMeta}>{item.brand || item.category}</Text>
                    <View style={styles.itemActions}>
                      <Button title="Dene" onPress={tryOn} variant="secondary" style={styles.tryButton} />
                      <Button title="Ödünç iste" onPress={() => setBorrowItem(item)} variant="ghost" style={styles.borrowButton} />
                    </View>
                  </View>
                </View>
              )}
            />
          </>
        )}
      </ScrollView>

      <Modal visible={Boolean(borrowItem)} transparent animationType="fade" onRequestClose={() => setBorrowItem(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Ödünç iste</Text>
            <Text style={styles.modalText}>{data.profile?.display_name}’dan “{borrowItem?.name}” parçasını ödünç iste.</Text>
            <TextField
              value={borrowMessage}
              onChangeText={setBorrowMessage}
              placeholder="Kısa bir not yaz…"
              multiline
              style={styles.messageInput}
            />
            <View style={styles.modalActions}>
              <Button title="Vazgeç" onPress={() => setBorrowItem(null)} variant="ghost" style={{ flex: 1 }} />
              <Button title="İsteği gönder" onPress={sendBorrowRequest} loading={sending} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

function EmptyBlock({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={28} color={colors.muted} />
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: 16 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  header: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  headerText: { flex: 1, minWidth: 0 },
  name: { fontFamily: fonts.display, fontSize: 22, color: colors.ink },
  handle: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
  badge: { fontFamily: fonts.regular, fontSize: 12, color: colors.primary, marginTop: 3 },
  loading: { paddingVertical: 50, alignItems: 'center', gap: 10 },
  loadingText: { color: colors.muted, fontFamily: fonts.medium, fontSize: 13 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  itemCard: { width: 78, height: 92, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceWarm, borderWidth: 1, borderColor: colors.line },
  itemImage: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  itemInfo: { flex: 1, minWidth: 0 },
  itemName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  itemMeta: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted, marginTop: 3 },
  itemActions: { flexDirection: 'row', gap: 6, marginTop: 9 },
  tryButton: { flex: 1, paddingHorizontal: 10, minHeight: 35, borderRadius: radius.full },
  borrowButton: { flex: 1, paddingHorizontal: 10, minHeight: 35, borderRadius: radius.full },
  empty: { alignItems: 'center', paddingVertical: 44, gap: 10 },
  emptyText: { color: colors.muted, fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  modalBackdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  modalCard: { width: '100%', backgroundColor: colors.background, borderRadius: radius.xl, padding: spacing.lg, gap: 14 },
  modalTitle: { fontFamily: fonts.display, fontSize: 22, color: colors.ink },
  modalText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted },
  messageInput: { minHeight: 90, paddingTop: 14, textAlignVertical: 'top' },
  modalActions: { flexDirection: 'row', gap: 10 },
});