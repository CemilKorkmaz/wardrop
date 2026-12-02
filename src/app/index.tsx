import { useWardrobe } from '@/context/WardrobeContext';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useEffect } from 'react';
import { router } from 'expo-router';
import AuthScreen from '@/screens/AuthScreen';
import { colors } from '@/theme';

export default function Index() {
  const { authReady, session, isGuest } = useWardrobe();

  useEffect(() => {
    if (!authReady) return;
    if (session || isGuest) {
      router.replace('/(tabs)/wardrobe');
    }
  }, [authReady, session, isGuest]);

  if (!authReady) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return <AuthScreen />;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
});
