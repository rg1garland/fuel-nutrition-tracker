import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { useColors } from '../../ui/theme';

const icon = (glyph: string) => ({ color }: { color: unknown }) => <Text style={{ color: color as string, fontSize: 18 }}>{glyph}</Text>;

export default function TabsLayout() {
  const colors = useColors();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primaryDark,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 11, paddingBottom: 2 },
        headerStyle: { backgroundColor: colors.bg, borderBottomColor: colors.border },
        headerTitleStyle: { color: colors.text },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: icon('●') }} />
      <Tabs.Screen name="add" options={{ title: 'Add food', tabBarIcon: icon('+') }} />
      <Tabs.Screen name="report" options={{ title: 'Report', tabBarIcon: icon('▤') }} />
      <Tabs.Screen name="train" options={{ title: 'Train', tabBarIcon: icon('↗') }} />
      <Tabs.Screen name="meals" options={{ title: 'Meals', tabBarIcon: icon('≡') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('⚙') }} />
    </Tabs>
  );
}
