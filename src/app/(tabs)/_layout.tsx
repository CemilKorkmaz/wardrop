import { Tabs } from 'expo-router/js-tabs';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme';

function TabIcon({ name, focused }: { name: keyof typeof Ionicons.glyphMap; focused: boolean }) {
  return <Ionicons name={name} size={25} color={focused ? colors.primary : colors.muted} />;
}

function AddTabIcon() {
  return (
    <View style={styles.addButton}>
      <Ionicons name="add" size={31} color={colors.white} />
    </View>
  );
}

export default function TabsLayout() {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.muted,
          tabBarStyle: styles.tabBar,
          tabBarLabelStyle: styles.tabLabel,
        }}
      >
        <Tabs.Screen
          name="wardrobe"
          options={{
            title: 'Dolabım',
            tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon name="bag-handle-outline" focused={focused} />,
          }}
        />
        <Tabs.Screen
          name="studio"
          options={{
            title: 'Stüdyo',
            tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon name="woman-outline" focused={focused} />,
          }}
        />
        <Tabs.Screen
          name="add"
          options={{
            title: 'Parça ekle',
            tabBarLabel: () => null,
            tabBarAccessibilityLabel: 'Parça ekle',
            tabBarIcon: () => <AddTabIcon />,
          }}
        />
        <Tabs.Screen
          name="friends"
          options={{
            title: 'Arkadaşlar',
            tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon name="people-outline" focused={focused} />,
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profil',
            tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon name="person-outline" focused={focused} />,
          }}
        />
      </Tabs>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  tabBar: { height: 66, paddingTop: 6, paddingBottom: 8, backgroundColor: colors.surface, borderTopColor: colors.line },
  tabLabel: { fontFamily: 'DMSans_500Medium', fontSize: 10 },
  addButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
});