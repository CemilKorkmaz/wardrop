import { useWardrobe } from '@/context/WardrobeContext';
import { Button, SectionTitle, TextField } from '@/components/ui';
import ProfileAvatar from '@/components/ProfileAvatar';
import { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { prepareImage } from '@/lib/images';
import { wardrobeShareUrl } from '@/lib/sharing';
import { colors, fonts, radius, spacing } from '@/theme';
import type { AvatarGender, BorrowRequest } from '@/types';

export default function ProfileScreen() {
  const wardrobe = useWardrobe();
  const { profile, isGuest, avatarGender, setAvatarGender, outfits, borrowRequests, updateProfile, updateProfileAvatar, signOut } = wardrobe;
  const insets = useSafeAreaInsets();
  const me = profile;
  const [editVisible, setEditVisible] = useState(false);
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const incomingBorrows = (borrowRequests ?? []).filter((r) => r.status === 'pending' && r.owner_id === me?.id);
  const outgoingBorrows = (borrowRequests ?? []).filter((r) => r.requester_id === me?.id && r.status !== 'returned');

  function openEditor() {
    setEditName(me?.display_name ?? '');
    setEditUsername(me?.username ?? '');
    setEditBio(me?.bio ?? '');
    setEditVisible(true);
  }

  async function saveProfile() {
    if (!editName.trim()) {
      Alert.alert('Ad gerekli', 'Profilinde görünecek bir ad yaz.');
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile({
        display_name: editName,
        username: editUsername,
        bio: editBio,
      });
      setEditVisible(false);
    } catch (error: any) {
      Alert.alert('Profil güncellenemedi', error?.message ?? 'Lütfen tekrar dene.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function changeAvatar() {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('İzin gerekli', 'Profil fotoğrafını değiştirmek için galeri izni vermelisin.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (result.canceled || !result.assets?.[0]) return;
      setAvatarBusy(true);
      const prepared = await prepareImage(result.assets[0].uri);
      await updateProfileAvatar(prepared.base64);
    } catch (error: any) {
      Alert.alert('Fotoğraf değiştirilemedi', error?.message ?? 'Lütfen başka bir fotoğrafla tekrar dene.');
    } finally {
      setAvatarBusy(false);
    }
  }

  async function shareWardrobe() {
    if (!me || isGuest) {
      Alert.alert('Hesap gerekli', 'Dolabını bağlantıyla paylaşmak için hesapla giriş yapmalısın.');
      return;
    }
    const url = wardrobeShareUrl(me.id);
    try {
      await Share.share(
        Platform.OS === 'ios'
          ? { title: 'Wardrop dolabım', url }
          : { title: 'Wardrop dolabım', message: `Wardrop dolabıma göz at: ${url}` },
      );
    } catch {
      Alert.alert('Paylaşım açılamadı', `Bağlantıyı elle gönderebilirsin:\n${url}`);
    }
  }

  async function toggleSharedCloset(value: boolean) {
    try {
      await updateProfile({ closet_public: value });
    } catch (error: any) {
      Alert.alert('Ayar değiştirilemedi', error?.message ?? 'Lütfen tekrar dene.');
    }
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 100 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Pressable onPress={changeAvatar} disabled={avatarBusy} style={styles.avatarButton}>
            <ProfileAvatar uri={me?.avatar_url} color={me?.avatar_color} name={me?.display_name} size={78} />
            <View style={styles.cameraBadge}>
              {avatarBusy ? <ActivityIndicator size="small" color={colors.white} /> : <Ionicons name="camera" size={15} color={colors.white} />}
            </View>
          </Pressable>
          <Text style={styles.name}>{me?.display_name || 'Profil'}</Text>
          <Text style={styles.handle}>@{me?.username}</Text>
          <Text style={styles.bio}>{me?.bio || 'Dolabınızı ve kombinlerinizi buradan yönetebilirsiniz.'}</Text>
          <Button title="Profili düzenle" onPress={openEditor} variant="secondary" icon="create-outline" style={styles.editButton} />
        </View>

        <View style={styles.shareCard}>
          <View style={styles.shareIcon}>
            <Ionicons name="share-social-outline" size={23} color={colors.primary} />
          </View>
          <View style={styles.shareTextWrap}>
            <Text style={styles.shareTitle}>Dolabımı arkadaşlarımla paylaş</Text>
            <Text style={styles.shareSubtitle}>WhatsApp bağlantısı oluştur; uygulama yüklüyse dolabın açılsın, değilse indirme sayfası gelsin.</Text>
          </View>
          <Button title="Paylaş" onPress={shareWardrobe} variant="secondary" style={styles.shareButton} />
        </View>
        <View style={styles.publicRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.publicLabel}>Bağlantıyla görüntülemeye açık</Text>
            <Text style={styles.publicHint}>Kapalıyken yalnızca arkadaşların dolabını görebilir.</Text>
          </View>
          <Switch
            value={me?.closet_public ?? true}
            onValueChange={toggleSharedCloset}
            trackColor={{ true: colors.rose, false: colors.line }}
            thumbColor={colors.white}
          />
        </View>

        <SectionTitle title="Avatarını seç" />
        <View style={styles.avatarOptions}>
          {([['female', 'Kadın', 'woman-outline'], ['male', 'Erkek', 'man-outline']] as [AvatarGender, string, keyof typeof Ionicons.glyphMap][]).map(([gender, label, icon]) => (
            <Pressable
              key={gender}
              onPress={() => void setAvatarGender(gender)}
              style={[styles.avatarOption, avatarGender === gender && styles.avatarOptionActive]}
            >
              <Ionicons name={icon} size={26} color={avatarGender === gender ? colors.white : colors.primary} />
              <Text style={[styles.avatarOptionText, avatarGender === gender && styles.avatarOptionTextActive]}>{label}</Text>
            </Pressable>
          ))}
        </View>

        <SectionTitle title="Bilgiler" />
        <View style={styles.form}>
          <Text style={styles.label}>Adınız</Text>
          <Text style={styles.input}>{me?.display_name}</Text>
          <Text style={styles.label}>Kullanıcı adınız</Text>
          <Text style={styles.input}>@{me?.username}</Text>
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

      <Modal visible={editVisible} animationType="slide" transparent onRequestClose={() => setEditVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Profili düzenle</Text>
              <Pressable onPress={() => setEditVisible(false)} hitSlop={10}>
                <Ionicons name="close" size={24} color={colors.ink} />
              </Pressable>
            </View>
            <TextField label="Ad soyad" value={editName} onChangeText={setEditName} placeholder="Adın" maxLength={60} />
            <TextField
              label="Kullanıcı adı"
              value={editUsername}
              onChangeText={setEditUsername}
              placeholder="kullaniciadi"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={24}
            />
            <TextField
              label="Biyografi"
              value={editBio}
              onChangeText={setEditBio}
              placeholder="Tarzını birkaç kelimeyle anlat"
              multiline
              maxLength={180}
              style={styles.bioInput}
            />
            <Button title="Değişiklikleri kaydet" onPress={saveProfile} loading={savingProfile} icon="checkmark" />
          </View>
        </View>
      </Modal>
    </>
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
      <ProfileAvatar uri={profile?.avatar_url} color={profile?.avatar_color} name={profile?.display_name} size={40} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.friendName}>{profile?.display_name || 'Kullanıcı'}</Text>
        <Text style={styles.friendHandle} numberOfLines={1}>{item.item?.name || 'Parça'} · “{item.message}”</Text>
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
  header: { paddingBottom: 4, alignItems: 'flex-start' },
  avatarButton: { marginBottom: 12 },
  cameraBadge: { position: 'absolute', right: -2, bottom: -2, width: 29, height: 29, borderRadius: 15, backgroundColor: colors.primary, borderWidth: 2, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: fonts.display, fontSize: 24, color: colors.ink },
  handle: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
  bio: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted, marginTop: 4 },
  editButton: { minHeight: 42, paddingHorizontal: 17, marginTop: 13 },
  shareCard: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  shareIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.blush, alignItems: 'center', justifyContent: 'center' },
  shareTextWrap: { flex: 1, minWidth: 0 },
  shareTitle: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  shareSubtitle: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16, color: colors.muted, marginTop: 3 },
  shareButton: { minHeight: 40, paddingHorizontal: 14 },
  publicRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: -7 },
  publicLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.primary },
  publicHint: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16, color: colors.muted, marginTop: 2 },
  avatarOptions: { flexDirection: 'row', gap: 12 },
  avatarOption: { flex: 1, minHeight: 86, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 8 },
  avatarOptionActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  avatarOptionText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.primary },
  avatarOptionTextActive: { color: colors.white },
  form: { gap: 14 },
  label: { fontFamily: fonts.medium, color: colors.ink, fontSize: 12 },
  input: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  outfitRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  outfitLook: { width: 56, height: 56, borderRadius: 14, backgroundColor: colors.surfaceWarm, borderWidth: 1, borderColor: colors.line },
  outfitName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  outfitSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  outfitButton: { paddingHorizontal: 10, minHeight: 30, borderRadius: radius.full },
  requestRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  friendName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  friendHandle: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  respondWrap: { gap: 6 },
  respondButton: { flex: 1, paddingHorizontal: 12, minHeight: 32, borderRadius: radius.full },
  statusText: { fontFamily: fonts.medium, fontSize: 12, color: colors.primary },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyText: { color: colors.muted, fontFamily: fonts.medium, fontSize: 13 },
  signOut: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 18, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, marginTop: 10 },
  signOutText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.danger },
  modalBackdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  modalCard: { backgroundColor: colors.background, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.lg, gap: 15 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  modalTitle: { fontFamily: fonts.display, fontSize: 23, color: colors.ink },
  bioInput: { minHeight: 90, paddingTop: 14, textAlignVertical: 'top' },
});