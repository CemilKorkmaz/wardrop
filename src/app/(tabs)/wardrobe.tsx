import { useWardrobe } from '@/context/WardrobeContext';
import { EmptyState, ItemCard, SectionTitle } from '@/components/ui';
import AddItemModal from '@/components/AddItemModal';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { categoryLabels, colors, fonts, radius, spacing } from '@/theme';

export default function WardrobeScreen() {
  const { items, loading } = useWardrobe();
  const insets = useSafeAreaInsets();
  const [modal, setModal] = useState(false);
  const [category, setCategory] = useState<'all' | 'top' | 'bottom' | 'dress' | 'outerwear' | 'shoes' | 'bag' | 'accessory'>('all');

  const filtered = items.filter((item) => category === 'all' || item.category === category);

  useEffect(() => {
    setCategory('all');
  }, []);

  return (
    <>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 100 }}>
        <View style={styles.headerRow}>
        <Text style={styles.title}>Dolabım</Text>
        <Text style={styles.count}>{filtered.length} parça</Text>
      </View>
      <SectionTitle title="Kategori filtresi" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
        <Pressable
          onPress={() => setCategory('all')}
          style={[styles.chip, category === 'all' && styles.chipActive]}
        >
          <Text style={[styles.chipText, category === 'all' && styles.chipTextActive]}>Hepsi</Text>
        </Pressable>
        {(['top', 'bottom', 'dress', 'outerwear', 'shoes', 'bag', 'accessory'] as const).map((item) => (
          <Pressable
            key={item}
            onPress={() => setCategory(item)}
            style={[styles.chip, category === item && styles.chipActive]}
          >
            <Text style={[styles.chipText, category === item && styles.chipTextActive]}>{categoryLabels[item]}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {loading ? (
        <View style={styles.loading}>
          <Text style={styles.loadingText}>Dolabın yükleniyor…</Text>
        </View>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="bag-handle-outline"
          title="Dolabın henüz boş"
          text="İlk kıyafetini eklemek için aşağıdaki düğmeye bas. Fotoğrafını çek, barkodunu okut veya mağaza bağlantısından ekle."
          action="Parça ekle"
          onAction={() => setModal(true)}
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: spacing.md }}
          renderItem={({ item }) => <ItemRow item={item} />}
        />
      )}
    </ScrollView>
    <AddItemModal visible={modal} onClose={() => setModal(false)} />
  </>
  );
}

function ItemRow({ item }: { item: import('@/types').WardrobeItem }) {
  const { toggleItemVisibility, deleteItem } = useWardrobe();
  const [deleting, setDeleting] = useState(false);

  function onDelete() {
    Alert.alert(
      'Parçayı sil',
      `“${item.name}” ürününü gerçekten silmek istiyor musun?`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Evet, sil',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteItem(item.id);
            } catch {
              Alert.alert('Silinemedi', 'Parça silinirken bir sorun oluştu. Lütfen tekrar dene.');
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  }

  return (
    <View style={styles.row}>
      <ItemCard item={item} onPress={() => toggleItemVisibility(item)} />
      <View style={styles.actions}>
        <Pressable
          onPress={() => toggleItemVisibility(item)}
          style={styles.actionButton}
        >
          <Ionicons name={item.is_public ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.primary} />
        </Pressable>
        <Pressable onPress={onDelete} disabled={deleting} style={styles.actionButton}>
          <Ionicons name={deleting ? 'reload-circle' : 'trash-outline'} size={20} color={colors.danger} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: 18 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontFamily: fonts.display, fontSize: 26, color: colors.ink, letterSpacing: -0.5 },
  count: { fontFamily: fonts.medium, fontSize: 14, color: colors.muted },
  chipsRow: { gap: 9, paddingRight: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted },
  chipTextActive: { color: colors.white },
  loading: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  loadingText: { fontFamily: fonts.regular, color: colors.muted, fontSize: 14 },
  row: { marginBottom: 12 },
  actions: { position: 'absolute', right: 12, top: 10, flexDirection: 'row', gap: 6 },
  actionButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.85)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
});