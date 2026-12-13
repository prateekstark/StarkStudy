import { Stack, useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { S, usePalette, useTypography } from '@/theme';
import { Btn, Screen } from '@/ui/kit';

export default function NotFoundScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: 'Not found' }} />
      <Screen>
        <View style={{ paddingTop: S.xxl, gap: S.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.accent }} />
            <Text style={[T.eyebrow, { color: C.accent }]}>404 · route missing</Text>
          </View>
          <Text style={T.display}>That screen isn&apos;t here.</Text>
          <Text style={[T.small, { color: C.muted }]}>
            Return to the study dashboard to browse decks and start a session.
          </Text>
          <View style={{ alignSelf: 'flex-start' }}>
            <Btn label="Back to StarkStudy" icon="home-outline" onPress={() => router.replace('/')} />
          </View>
        </View>
      </Screen>
    </>
  );
}
