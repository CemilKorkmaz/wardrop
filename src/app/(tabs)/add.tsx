import AddItemModal from '@/components/AddItemModal';
import { useFocusEffect } from '@react-navigation/native';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme';

export default function AddItemRoute() {
  const [visible, setVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setVisible(true);
      return () => setVisible(false);
    }, []),
  );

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