import { useWardrobe } from '@/context/WardrobeContext';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import AuthScreen from '@/screens/AuthScreen';
import { colors } from '@/theme';

export default function Index() {
  const { authReady, session, isGuest } = useWardrobe();

  useEffect(() => {
    if (!authReady || (!session && !isGuest)) return;
    let mounted = true;
    AsyncStorage.getItem('wardrop_pending_route')
      .then((path) => {
        if (!mounted) return;
        if (path?.startsWith('/friend/')) {
          void AsyncStorage.removeItem('wardrop_pending_route');
          router.replace(path);
          return;
        }
        router.replace('/(tabs)/wardrobe');
      })
      .catch(() => {
        if (mounted) router.replace('/(tabs)/wardrobe');
      });
    return () => { mounted = false; };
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
