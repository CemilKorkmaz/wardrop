import { useWardrobe } from '@/context/WardrobeContext';
import { Button, SectionTitle, TextField } from '@/components/ui';
import ProfileAvatar from '@/components/ProfileAvatar';
import { useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { colors, fonts, radius, spacing } from '@/theme';
import type { Profile } from '@/types';

const TABS: { key: 'friends' | 'incoming' | 'outgoing'; label: string }[] = [
  { key: 'friends', label: 'Arkadaşlarım' },
  { key: 'incoming', label: 'Gelen istekler' },
  { key: 'outgoing', label: 'Gönderilenler' },
];

export default function FriendsScreen() {
  const wardrobe = useWardrobe();
  const { friends, incomingRequests, outgoingRequests, searchProfiles, sendFriendRequest, respondFriendRequest, removeFriend, isGuest } = wardrobe;
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string }>();
  const [active, setActive] = useState<'friends' | 'incoming' | 'outgoing'>('friends');
  const [query, setQuery] = useState(params.q ?? '');
  const [results, setResults] = useState<Profile[]>([]);
  const [searching, setSearching] = useState(false);
  const [requestingId, setRequestingId] = useState<string | null>(null);

  const friendIds = useMemo(() => new Set(friends.map((friend) => friend.id)), [friends]);
  const outgoingByProfile = useMemo(() => new Map(outgoingRequests.map((request) => [request.addressee_id, request])), [outgoingRequests]);
  const incomingByProfile = useMemo(() => new Map(incomingRequests.map((request) => [request.requester_id, request])), [incomingRequests]);

  useEffect(() => {
    if (isGuest) return;
    const clean = query.trim();
    if (clean.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      void runSearch();
    }, 350);
    return () => clearTimeout(timer);
  }, [query, isGuest]);

  async function runSearch() {
    const clean = query.trim();
    if (clean.length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    try {
      setResults(await searchProfiles(clean));
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function onSearch() {
    if (query.trim().length < 2) return;
    setActive('friends');
    await runSearch();
  }

  async function addFriend(profile: Profile) {
    setRequestingId(profile.id);
    try {
      await sendFriendRequest(profile);
      Alert.alert('İstek gönderildi', `${profile.display_name} arkadaşlık isteğini kabul edince dolaplarınızı görebilirsiniz.`);
    } catch (error: any) {
      Alert.alert('Arkadaş eklenemedi', error?.message ?? 'Lütfen tekrar dene.');
    } finally {
      setRequestingId(null);
    }
  }

  async function acceptRequest(id: string) {
    try {
      await respondFriendRequest(id, true);
      Alert.alert('Arkadaş eklendi', 'Artık birbirinizin genel dolabını görebilirsiniz.');
    } catch (error: any) {
      Alert.alert('İstek yanıtlanamadı', error?.message ?? 'Lütfen tekrar dene.');
    }
  }

  function searchAction(profile: Profile) {
    if (friendIds.has(profile.id)) {
      return <Text style={styles.statusBadge}>Arkadaşsınız</Text>;
    }
    const incoming = incomingByProfile.get(profile.id);
    if (incoming) {
      return <Button title="Kabul et" onPress={() => acceptRequest(incoming.id)} variant="secondary" style={styles.resultButton} />;
    }
    if (outgoingByProfile.has(profile.id)) {
      return <Text style={styles.statusBadge}>İstek gönderildi</Text>;
    }
    return (
      <Button
        title="Ekle"
        onPress={() => addFriend(profile)}
        loading={requestingId === profile.id}
        variant="secondary"
        style={styles.resultButton}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 100 }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <Text style={styles.title}>Arkadaşlar</Text>
        <Text style={styles.subtitle}>Arkadaşlarının dolabına göz at ve parçaları dene</Text>
      </View>

      <View style={styles.tabsWrap}>
        {TABS.map((t) => (
          <Pressable key={t.key} onPress={() => setActive(t.key)} style={[styles.tab, active === t.key && styles.tabActive]}>
            <Text style={[styles.tabText, active === t.key && styles.tabTextActive]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>

      {active === 'friends' ? (
        <>
          {isGuest ? (
            <View style={styles.guestNotice}>
              <Ionicons name="information-circle-outline" size={20} color={colors.primary} />
              <Text style={styles.guestNoticeText}>Arkadaş aramak ve istek göndermek için hesapla giriş yapmalısın.</Text>
            </View>
          ) : (
            <>
              <View style={styles.searchRow}>
                <View style={styles.searchField}>
                  <TextField
                    value={query}
                    onChangeText={setQuery}
                    placeholder="İsim veya kullanıcı adı ara…"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="search"
                    onSubmitEditing={onSearch}
                  />
                </View>
                <Button title="Ara" onPress={onSearch} loading={searching} variant="secondary" style={styles.searchButton} />
              </View>
              {results.length > 0 ? (
                <>
                  <SectionTitle title={`Sonuçlar (${results.length})`} />
                  <FlatList
                    data={results}
                    keyExtractor={(p) => p.id}
                    contentContainerStyle={{ paddingHorizontal: spacing.md }}
                    renderItem={({ item }) => (
                      <View style={styles.resultRow}>
                        <ProfileAvatar uri={item.avatar_url} color={item.avatar_color} name={item.display_name} size={44} />
                        <View style={styles.rowText}>
                          <Text numberOfLines={1} style={styles.resultName}>{item.display_name}</Text>
                          <Text numberOfLines={1} style={styles.resultHandle}>@{item.username}</Text>
                        </View>
                        {searchAction(item)}
                      </View>
                    )}
                  />
                </>
              ) : query.trim().length >= 2 && !searching ? (
                <View style={styles.empty}><Text style={styles.emptyText}>Arama sonucu yok.</Text></View>
              ) : null}
            </>
          )}
          <SectionTitle title={`Arkadaşlarım (${friends.length})`} />
          {friends.length === 0 ? (
            <EmptyBlock icon="people-outline" text="Henüz arkadaşın yok. Yukarıdan ara ve arkadaşlık isteği gönder." />
          ) : (
            <FlatList
              data={friends}
              keyExtractor={(p) => p.id}
              contentContainerStyle={{ paddingHorizontal: spacing.md }}
              renderItem={({ item }) => (
                <View style={styles.friendRow}>
                  <ProfileAvatar uri={item.avatar_url} color={item.avatar_color} name={item.display_name} size={44} />
                  <View style={styles.rowText}>
                    <Text numberOfLines={1} style={styles.friendName}>{item.display_name}</Text>
                    <Text numberOfLines={1} style={styles.friendHandle}>@{item.username}</Text>
                  </View>
                  <View style={styles.friendActions}>
                    <Button title="Dolabına git" onPress={() => router.push(`/friend/${item.id}`)} variant="secondary" style={styles.friendButton} />
                  </View>
                </View>
              )}
            />
          )}
        </>
      ) : active === 'incoming' ? (
        <>
          <SectionTitle title={`Gelen istekler (${incomingRequests.length})`} />
          {incomingRequests.length === 0 ? (
            <EmptyBlock icon="mail-outline" text="Gelen arkadaşlık isteğin yok." />
          ) : (
            <FlatList
              data={incomingRequests}
              keyExtractor={(r) => r.id}
              contentContainerStyle={{ paddingHorizontal: spacing.md }}
              renderItem={({ item }) => {
                const profile = item.profile;
                return (
                  <View style={styles.requestRow}>
                    <ProfileAvatar uri={profile?.avatar_url} color={profile?.avatar_color} name={profile?.display_name} size={44} />
                    <View style={styles.rowText}>
                      <Text numberOfLines={1} style={styles.friendName}>{profile?.display_name || 'Kullanıcı'}</Text>
                      <Text numberOfLines={1} style={styles.friendHandle}>@{profile?.username}</Text>
                    </View>
                    <View style={styles.respondWrap}>
                      <Button title="Kabul et" onPress={() => acceptRequest(item.id)} variant="secondary" style={styles.respondButton} />
                      <Button title="Red et" onPress={() => respondFriendRequest(item.id, false)} variant="ghost" style={styles.respondButton} />
                    </View>
                  </View>
                );
              }}
            />
          )}
        </>
      ) : (
        <>
          <SectionTitle title={`Gönderilen istekler (${outgoingRequests.length})`} />
          {outgoingRequests.length === 0 ? (
            <EmptyBlock icon="paper-plane-outline" text="Henüz arkadaşlık isteği göndermedin." />
          ) : (
            <FlatList
              data={outgoingRequests}
              keyExtractor={(r) => r.id}
              contentContainerStyle={{ paddingHorizontal: spacing.md }}
              renderItem={({ item }) => {
                const profile = item.profile;
                return (
                  <View style={styles.requestRow}>
                    <ProfileAvatar uri={profile?.avatar_url} color={profile?.avatar_color} name={profile?.display_name} size={44} />
                    <View style={styles.rowText}>
                      <Text numberOfLines={1} style={styles.friendName}>{profile?.display_name || 'Kullanıcı'}</Text>
                      <Text numberOfLines={1} style={styles.friendHandle}>@{profile?.username} · Bekliyor</Text>
                    </View>
                    <Button title="Geri al" onPress={() => removeFriend(profile?.id ?? item.addressee_id)} variant="ghost" style={styles.respondButton} />
                  </View>
                );
              }}
            />
          )}
        </>
      )}

      <View style={{ height: 20 }} />
    </ScrollView>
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
  content: { padding: spacing.md, gap: 16 },
  headerRow: { gap: 6 },
  title: { fontFamily: fonts.display, fontSize: 26, color: colors.ink, letterSpacing: -0.5 },
  subtitle: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  tabsWrap: { flexDirection: 'row', gap: 6 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
  tabTextActive: { color: colors.white },
  guestNotice: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 13, borderRadius: radius.md, backgroundColor: colors.blush },
  guestNoticeText: { flex: 1, fontFamily: fonts.medium, fontSize: 12, lineHeight: 18, color: colors.primaryDark },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 4 },
  searchField: { flex: 1, minWidth: 0 },
  searchButton: { width: 76, minHeight: 52, paddingHorizontal: 0, flexShrink: 0 },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  rowText: { flex: 1, minWidth: 0 },
  resultName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  resultHandle: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  resultButton: { minWidth: 76, paddingHorizontal: 14, minHeight: 38, borderRadius: radius.full, flexShrink: 0 },
  statusBadge: { maxWidth: 104, fontFamily: fonts.medium, fontSize: 11, lineHeight: 16, color: colors.muted, textAlign: 'right' },
  friendRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  friendName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  friendHandle: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  friendActions: { flexShrink: 0 },
  friendButton: { minHeight: 38, paddingHorizontal: 13, borderRadius: radius.full },
  requestRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  respondWrap: { gap: 6, flexShrink: 0 },
  respondButton: { minWidth: 82, paddingHorizontal: 12, minHeight: 34, borderRadius: radius.full },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyText: { color: colors.muted, fontFamily: fonts.medium, fontSize: 13 },
});