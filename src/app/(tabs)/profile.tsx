import { useWardrobe } from '@/context/WardrobeContext';
import { Button, SectionTitle } from '@/components/ui';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, radius, spacing } from '@/theme';
import type { BorrowRequest, Outfit, Profile } from '@/types';

export default function ProfileScreen() {
  const wardrobe = useWardrobe();
  const { profile, items, outfits, borrowRequests, updateProfile, respondBorrow, signOut } = wardrobe;
  const insets = useSafeAreaInsets();
  const me = profile;
  const incomingBorrows = (borrowRequests ?? []).filter((r) => r.status === 'pending' && r.owner_id === me?.id);
  const outgoingBorrows = (borrowRequests ?? []).filter((r) => r.requester_id === me?.id && r.status !== 'returned');

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 100 }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <View style={[styles.avatarDot, { backgroundColor: me?.avatar_color ?? colors.blush }]} />
        <Text style={styles.name}>{me?.display_name || 'Profil'}</Text>
        <Text style={styles.handle}>@{me?.username}</Text>
        <Text style={styles.bio}>{me?.bio || 'Dolabınızı ve kombinlerinizi buradan yönetebilirsiniz.'}</Text>
        <View style={styles.publicRow}>
          <Text style={styles.publicLabel}>Dolabımı arkadaşlarımla paylaş</Text>
        </View>
      </View>

      <SectionTitle title="Bilgiler" />
      <View style={styles.form}>
        <Text style={styles.label}>Adınız</Text>
        <Text style={styles.input}>{me?.display_name}</Text>
        <Text style={styles.label}>Kullanıcı adınız</Text>
        <Text style={styles.input}>{me?.username}</Text>
        <Text style={styles.label}>Biyografi</Text>
        <Text style={styles.input}>{me?.bio || 'Biyografi yok'}</Text>
      </View>

      <SectionTitle title={`Kayıtlı kombinlerim (${outfits.length})`} />
      {outfits.length === 0 ? (
        <EmptyBlock icon="bookmarks-outline" text="Henüz kayıtlı kombinin yok. Stüdyo’da oluşturduğun kombinleri buradan kaydedebilirsin." />
      ) : (
        <FlatList
          data={outfits}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ paddingHorizontal: spacing.md }}
          renderItem={({ item }) => (
            <Pressable style={styles.outfitRow}>
              <View style={styles.outfitLook} />
              <View style={{ flex: 1 }}>
                <Text style={styles.outfitName}>{item.name}</Text>
                <Text style={styles.outfitSub}>{item.look_data.length} parça · {item.is_public ? 'Genel' : 'Özel'}</Text>
              </View>
              <Button title="Sil" onPress={() => deleteOutfitConfirm(item.id)} variant="ghost" style={styles.outfitButton} />
            </Pressable>
          )}
        />
      )}

      <SectionTitle title={`Gelen ödünç istekleri (${incomingBorrows.length})`} />
      {incomingBorrows.length === 0 ? (
        <EmptyBlock icon="chatbubbles-outline" text="Henüz gelen ödünç isteğin yok." />
      ) : (
        <FlatList
          data={incomingBorrows}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ paddingHorizontal: spacing.md }}
          renderItem={({ item }) => <BorrowRequestRow item={item} dir="incoming" />}
        />
      )}

      <SectionTitle title={`Gönderdiğim istekler (${outgoingBorrows.length})`} />
      {outgoingBorrows.length === 0 ? (
        <EmptyBlock icon="paper-plane-outline" text="Ödünç istemi göndermedin." />
      ) : (
        <FlatList
          data={outgoingBorrows}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ paddingHorizontal: spacing.md }}
          renderItem={({ item }) => <BorrowRequestRow item={item} dir="outgoing" />}
        />
      )}

      <Pressable onPress={confirmSignOut} style={styles.signOut}>
        <Ionicons name="log-out-outline" size={20} color={colors.danger} />
        <Text style={styles.signOutText}>Çıkış yap</Text>
      </Pressable>

      <View style={{ height: 20 }} />
    </ScrollView>
  );

  function deleteOutfitConfirm(id: string) {
    Alert.alert('Kombini sil', 'Bu kombini silmek istediğinden emin misin?', [
      { text: 'İptal', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: () => wardrobe.deleteOutfit(id) },
    ]);
  }

  function confirmSignOut() {
    Alert.alert('Çıkış yap', 'Hesabından çıkış yapmak istediğinden emin misin?', [
      { text: 'İptal', style: 'cancel' },
      { text: 'Çıkış', style: 'destructive', onPress: signOut },
    ]);
  }
}

function BorrowRequestRow({ item, dir }: { item: BorrowRequest; dir: 'incoming' | 'outgoing' }) {
  const wardrobe = useWardrobe();
  const profile = dir === 'incoming' ? item.requester : item.owner;
  return (
    <Pressable style={styles.requestRow}>
      <View style={[styles.friendAvatar, { backgroundColor: profile?.avatar_color ?? colors.blush }]} />
      <View style={{ flex: 1 }}>
        <Text style={styles.friendName}>{profile?.display_name || 'Kullanıcı'}</Text>
        <Text style={styles.friendHandle}>{item.item?.name || 'Parça'} · “{item.message}”</Text>
      </View>
      {dir === 'incoming' ? (
        <View style={styles.respondWrap}>
          <Button title="Kabul et" onPress={() => wardrobe.respondBorrow(item.id, 'accepted')} variant="secondary" style={styles.respondButton} />
          <Button title="Red et" onPress={() => wardrobe.respondBorrow(item.id, 'declined')} variant="ghost" style={styles.respondButton} />
        </View>
      ) : (
        <Text style={styles.statusText}>{item.status === 'accepted' ? 'Kabul edildi' : item.status === 'declined' ? 'Reddedildi' : 'Beklemede'}</Text>
      )}
    </Pressable>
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
  header: { paddingBottom: 12 },
  avatarDot: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  name: { fontFamily: fonts.display, fontSize: 24, color: colors.ink },
  handle: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
  bio: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted, marginTop: 4 },
  publicRow: { marginTop: 10 },
  publicLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.primary },
  form: { gap: 14 },
  label: { fontFamily: fonts.medium, color: colors.ink, fontSize: 12 },
  input: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  outfitRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  outfitLook: { width: 56, height: 56, borderRadius: 14, backgroundColor: colors.surfaceWarm, borderWidth: 1, borderColor: colors.line },
  outfitName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  outfitSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  outfitButton: { paddingHorizontal: 10, minHeight: 30, borderRadius: radius.full },
  requestRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  friendAvatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  friendName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  friendHandle: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  respondWrap: { gap: 6 },
  respondButton: { flex: 1, paddingHorizontal: 12, minHeight: 32, borderRadius: radius.full },
  statusText: { fontFamily: fonts.medium, fontSize: 12, color: colors.primary },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyText: { color: colors.muted, fontFamily: fonts.medium, fontSize: 13 },
  signOut: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 18, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, marginTop: 10 },
  signOutText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.danger },
});