import { Tabs } from 'expo-router/js-tabs';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

function TabIcon({ name, focused }: { name: keyof typeof Ionicons.glyphMap; focused: boolean }) {
  return <Ionicons name={name} size={26} color={focused ? colors.primary : colors.muted} />;
}

export default function TabsLayout() {
  return (
    <Tabs>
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
  );
}
