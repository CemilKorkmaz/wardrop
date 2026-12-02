import { useWardrobe } from '@/context/WardrobeContext';
import { Button, SectionTitle, TextField } from '@/components/ui';
import { useEffect, useState } from 'react';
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
  const { friends, incomingRequests, outgoingRequests, searchProfiles, sendFriendRequest, respondFriendRequest, removeFriend } = wardrobe;
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string }>();
  const [active, setActive] = useState<'friends' | 'incoming' | 'outgoing'>('friends');
  const [query, setQuery] = useState(params.q ?? '');
  const [results, setResults] = useState<Profile[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (query.trim().length >= 2) runSearch();
  }, [query]);

  async function runSearch() {
    setSearching(true);
    try { setResults(await searchProfiles(query)); } catch { setResults([]); } finally { setSearching(false); }
  }

  async function onSearch() {
    if (query.trim().length < 2) return;
    runSearch();
    setActive('friends');
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 100 }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <Text style={styles.title}>Arkadaşlar</Text>
        <Text style={styles.subtitle}>Arkadaşların dolabına göz at ve parçaları dene</Text>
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
          <View style={styles.searchRow}>
            <TextField value={query} onChangeText={setQuery} placeholder="İsim veya kullanıcı adı ara…" />
            <Button title="Ara" onPress={onSearch} loading={searching} variant="secondary" />
          </View>
          {results.length > 0 ? (
            <>
              <SectionTitle title={`Sonuçlar (${results.length})`} />
              <FlatList
                data={results}
                keyExtractor={(p) => p.id}
                contentContainerStyle={{ paddingHorizontal: spacing.md }}
                renderItem={({ item }) => (
                  <Pressable style={styles.resultRow}>
                    <View style={styles.resultAvatar}><Ionicons name="person-circle-outline" size={34} color={colors.muted} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.resultName}>{item.display_name}</Text>
                      <Text style={styles.resultHandle}>@{item.username}</Text>
                    </View>
                    <Button title="Ekle" onPress={() => sendFriendRequest(item)} variant="secondary" style={styles.resultButton} />
                  </Pressable>
                )}
              />
            </>
          ) : searching ? (
            <View style={styles.empty}><Text style={styles.emptyText}>Arama sonucu yok.</Text></View>
          ) : null}
          <SectionTitle title={`Arkadaşlarım (${friends.length})`} />
          {friends.length === 0 ? (
            <EmptyBlock icon="people-outline" text="Henüz arkadaşın yok. Yukarıdan ara ve arkadaşlık isteği gönder." />
          ) : (
            <FlatList
              data={friends}
              keyExtractor={(p) => p.id}
              contentContainerStyle={{ paddingHorizontal: spacing.md }}
              renderItem={({ item }) => (
                <Pressable style={styles.friendRow}>
                  <View style={[styles.friendAvatar, { backgroundColor: item.avatar_color }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.friendName}>{item.display_name}</Text>
                    <Text style={styles.friendHandle}>@{item.username}</Text>
                  </View>
                  <View style={styles.friendActions}>
                    <Button title="Dolabına git" onPress={() => router.push(`/(tabs)/friend-wardrobe/${item.id}`)} variant="secondary" />
                  </View>
                </Pressable>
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
                  <Pressable style={styles.requestRow}>
                    <View style={[styles.friendAvatar, { backgroundColor: profile?.avatar_color ?? colors.blush }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.friendName}>{profile?.display_name || 'Kullanıcı'}</Text>
                      <Text style={styles.friendHandle}>@{profile?.username}</Text>
                    </View>
                    <View style={styles.respondWrap}>
                      <Button title="Kabul et" onPress={() => respondFriendRequest(item.id, true)} variant="secondary" style={styles.respondButton} />
                      <Button title="Red et" onPress={() => respondFriendRequest(item.id, false)} variant="ghost" style={styles.respondButton} />
                    </View>
                  </Pressable>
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
                  <Pressable style={styles.requestRow}>
                    <View style={[styles.friendAvatar, { backgroundColor: profile?.avatar_color ?? colors.blush }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.friendName}>{profile?.display_name || 'Kullanıcı'}</Text>
                      <Text style={styles.friendHandle}>@{profile?.username} · {item.status}</Text>
                    </View>
                    <Button title="Geri al" onPress={() => removeFriend(profile?.id ?? item.addressee_id)} variant="ghost" style={styles.respondButton} />
                  </Pressable>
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
  searchRow: { flexDirection: 'row', gap: 9, marginBottom: 4 },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  resultAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.blush, alignItems: 'center', justifyContent: 'center' },
  resultName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  resultHandle: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  resultButton: { paddingHorizontal: 14, minHeight: 36, borderRadius: radius.full },
  friendRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  friendAvatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  friendName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  friendHandle: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  friendActions: { gap: 6 },
  requestRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  respondWrap: { gap: 6 },
  respondButton: { flex: 1, paddingHorizontal: 12, minHeight: 34, borderRadius: radius.full },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyText: { color: colors.muted, fontFamily: fonts.medium, fontSize: 13 },
});