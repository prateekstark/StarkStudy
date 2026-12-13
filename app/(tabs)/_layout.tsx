import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { View } from 'react-native';

import { R, tint, usePalette } from '@/theme';

function TabIcon({
  name,
  focused,
  color,
}: {
  name: React.ComponentProps<typeof Ionicons>['name'];
  focused: boolean;
  color: string;
}) {
  const C = usePalette();
  return (
    <View
      style={{
        paddingHorizontal: 14,
        paddingVertical: 3,
        borderRadius: R.pill,
        backgroundColor: focused ? tint(C.accent, C.mode === 'light' ? 0.14 : 0.18) : 'transparent',
      }}
    >
      <Ionicons name={name} size={19} color={color} />
    </View>
  );
}

export default function TabLayout() {
  const C = usePalette();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.accent,
        tabBarInactiveTintColor: C.faint,
        tabBarStyle: {
          backgroundColor: C.surface,
          borderTopColor: C.border,
          borderTopWidth: 1,
          height: 68,
          paddingTop: 4,
          paddingBottom: 8,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700', letterSpacing: 0.3 },
        sceneStyle: { backgroundColor: C.bg },
        tabBarItemStyle: { borderRadius: R.md },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Study',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? 'layers' : 'layers-outline'} focused={focused} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="folders"
        options={{
          title: 'Library',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? 'folder-open' : 'folder-open-outline'} focused={focused} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="progress"
        options={{
          title: 'Progress',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? 'stats-chart' : 'stats-chart-outline'} focused={focused} color={String(color)} />
          ),
        }}
      />
    </Tabs>
  );
}
