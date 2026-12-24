import React from 'react';

import * as haptics from '@/data/haptics';
import { isUnchecked } from '@/data/session';
import { useStore } from '@/data/store';
import type { Card } from '@/types';
import { Btn, Notice } from '@/ui/kit';

/** Warns that an answer was drafted by AI, and lets the user mark it as checked. */
export function UncheckedNotice({ card }: { card: Card }) {
  const { dispatch } = useStore();
  if (!isUnchecked(card)) return null;
  return (
    <Notice
      text="AI-written. Compare with your notes."
      action={
        <Btn
          label="Checked"
          small
          variant="secondary"
          testID="mark-checked"
          onPress={() => {
            haptics.tick();
            dispatch({ type: 'updateCard', id: card.id, patch: { tag: '' } });
          }}
        />
      }
    />
  );
}
