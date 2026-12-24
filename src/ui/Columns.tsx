import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { S, usePalette, useTypography } from '@/theme';

export interface Column {
  key: string;
  tick: string;
  value: number;
  /** Full reading, shown when the column is touched or hovered. */
  detail: string;
}

/** Single-series column chart. Touch or hover a column to read it; the caption sums up the rest. */
export function Columns({
  data,
  caption,
  markIndex,
  height = 96,
}: {
  data: Column[];
  caption: string;
  markIndex?: number;
  height?: number;
}) {
  const C = usePalette();
  const T = useTypography();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const peak = data.findIndex((d) => d.value === max);
  return (
    <View style={{ gap: S.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
        {data.map((d, i) => (
          <Pressable
            key={d.key}
            accessibilityLabel={d.detail}
            onPress={() => setActive(active === i ? null : i)}
            onHoverIn={() => setActive(i)}
            onHoverOut={() => setActive(null)}
            style={{ flex: 1, alignItems: 'center' }}
          >
            <Text style={[T.micro, { color: C.muted, height: 18, fontVariant: ['tabular-nums'] }]}>
              {d.value > 0 && (i === active || (active === null && i === peak)) ? d.value : ''}
            </Text>
            <View
              style={{
                height,
                width: '100%',
                justifyContent: 'flex-end',
                alignItems: 'center',
                borderBottomWidth: 1,
                borderBottomColor: C.borderHi,
              }}
            >
              <View
                style={{
                  width: '100%',
                  maxWidth: 24,
                  height: d.value ? Math.max(3, (d.value / max) * height) : 0,
                  backgroundColor: C.accent,
                  opacity: active === null || active === i ? 1 : 0.45,
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                }}
              />
            </View>
            <Text
              numberOfLines={1}
              style={[
                T.micro,
                {
                  marginTop: 4,
                  color: i === markIndex ? C.heading : C.muted,
                  fontWeight: i === markIndex ? '700' : '400',
                },
              ]}
            >
              {d.tick}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={T.small}>{active === null ? caption : data[active].detail}</Text>
    </View>
  );
}
