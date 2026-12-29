import { Pressable, Text } from 'react-native';
import { useColors } from './theme';

export function BarcodeIcon({ onPress }: { onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      role="button"
      accessibilityLabel="Scan a barcode"
      onPress={onPress}
      style={{ minWidth: 48, minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ color: colors.text, fontSize: 24, fontWeight: '700' }}>▥</Text>
    </Pressable>
  );
}
