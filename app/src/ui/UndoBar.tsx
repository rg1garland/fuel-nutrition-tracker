import { useEffect } from 'react';
import { AccessibilityInfo, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dismissUndo, takeUndo, useUndo } from '../lib/undo';
import { useColors } from './theme';

const SHOWN_MS = 5000;
/** Finding the button takes longer with a screen reader. */
const SHOWN_MS_SCREEN_READER = 20_000;

/** "Removed Banana. Undo", above whatever screen is open. */
export function UndoBar() {
  const offer = useUndo((s) => s.offer);
  const colors = useColors();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!offer) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(`${offer.message} Undo is available.`);
    // The web version of this check always says yes, so it is only asked on phones.
    void (Platform.OS === 'web' ? Promise.resolve(false) : AccessibilityInfo.isScreenReaderEnabled().catch(() => false)).then((reader) => {
      if (!gone) timer = setTimeout(dismissUndo, reader ? SHOWN_MS_SCREEN_READER : SHOWN_MS);
    });
    return () => { gone = true; clearTimeout(timer); };
  }, [offer]);
  if (!offer) return null;
  return (
    <View style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + 92, pointerEvents: 'box-none' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.chrome, borderRadius: 12, borderWidth: 1, borderColor: colors.chromeMuted, paddingLeft: 16, paddingRight: 4 }}>
        <Text role="status" accessibilityLiveRegion="polite" style={{ flex: 1, color: colors.onChrome, fontSize: 15, paddingVertical: 12 }}>{offer.message}</Text>
        <Pressable role="button" accessibilityLabel="Undo" onPress={takeUndo} style={{ minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: colors.chromeActive, fontSize: 15, fontWeight: '800' }}>Undo</Text>
        </Pressable>
      </View>
    </View>
  );
}
