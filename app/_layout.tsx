import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';

import { StoreProvider } from '@/data/store';
import { usePalette } from '@/theme';

function RootNavigator() {
  const C = usePalette();
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style={C.mode === 'light' ? 'dark' : 'light'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: C.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="subject/[subject]" />
        <Stack.Screen name="folder/[id]" />
        <Stack.Screen name="card/[id]" />
        <Stack.Screen name="study" options={{ animation: 'fade' }} />
        <Stack.Screen name="session" />
        <Stack.Screen name="mock" options={{ animation: 'fade' }} />
        <Stack.Screen name="mains" options={{ animation: 'fade' }} />
        <Stack.Screen name="settings" />
        <Stack.Screen name="add" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <StoreProvider>
      <RootNavigator />
    </StoreProvider>
  );
}
