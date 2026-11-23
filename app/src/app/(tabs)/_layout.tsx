import { Tabs, useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { dateKey } from '../../core/calc';
import { SLOT_LABEL } from '../../lib/format';
import { isDayLocked, useDayView } from '../../lib/dayView';
import { ReportIcon, SettingsIcon, TodayIcon, TrainIcon } from '../../ui/TabIcons';
import { useColors } from '../../ui/theme';

/** The Add button sits in the middle of the tab bar so it is always in reach, whatever the screen is scrolled to. */
function AddTabButton() {
  const router = useRouter();
  const colors = useColors();
  const date = useDayView((s) => s.date);
  const selected = useDayView((s) => s.selected);
  const unlockedDate = useDayView((s) => s.unlockedDate);
  const locked = isDayLocked(date, unlockedDate, dateKey(new Date()));
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Pressable
        role="button"
        accessibilityLabel={locked ? 'Add food (day is locked)' : `Add food to ${SLOT_LABEL[selected]}`}
        aria-disabled={locked}
        disabled={locked}
        onPress={() => router.push({ pathname: '/add-food', params: { date, slot: selected } })}
        style={{ marginTop: -14, width: 48, height: 48, borderRadius: 24, backgroundColor: locked ? colors.chromeMuted : colors.primary, borderWidth: 4, borderColor: colors.chrome, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ color: colors.onPrimary, fontSize: 28, lineHeight: 30, fontWeight: '700' }}>+</Text>
      </Pressable>
      <Text style={{ color: colors.chromeMuted, fontSize: 11, lineHeight: 13, marginTop: 1 }}>{locked ? 'Locked' : SLOT_LABEL[selected]}</Text>
    </View>
  );
}

export default function TabsLayout() {
  const colors = useColors();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.chromeActive,
        tabBarInactiveTintColor: colors.chromeMuted,
        tabBarStyle: { backgroundColor: colors.chrome, borderTopColor: colors.chrome },
        tabBarLabelStyle: { fontSize: 11, paddingBottom: 2 },
        headerStyle: { backgroundColor: colors.chrome, borderBottomColor: colors.chrome },
        headerTitleStyle: { color: colors.onChrome },
        headerTintColor: colors.onChrome,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: ({ color }) => <TodayIcon color={color as string} /> }} />
      <Tabs.Screen name="report" options={{ title: 'Report', tabBarIcon: ({ color }) => <ReportIcon color={color as string} /> }} />
      <Tabs.Screen name="create" options={{ title: 'Add', tabBarButton: () => <AddTabButton /> }} />
      <Tabs.Screen name="train" options={{ title: 'Train', tabBarIcon: ({ color }) => <TrainIcon color={color as string} /> }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: ({ color }) => <SettingsIcon color={color as string} fill={colors.chrome} /> }} />
    </Tabs>
  );
}
