import AddItemModal from '@/components/AddItemModal';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme';

// Orta "+" düğmesi bu rotaya geçmeden modalı doğrudan açar.
// Rota, derin bağlantı veya eski gezinme durumları için güvenli bir yedek olarak kalır.
export default function AddItemRoute() {
  const [visible, setVisible] = useState(true);

  function close() {
    setVisible(false);
    router.replace('/(tabs)/wardrobe');
  }

  return (
    <View style={styles.container}>
      <AddItemModal visible={visible} onClose={close} onAdded={close} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
});