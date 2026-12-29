import type { ReactNode } from 'react';
import { InputAccessoryView, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { space, useColors, useThemedStyles, type Palette } from './theme';

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { padding: space.lg, gap: space.md, paddingBottom: 48 },
    card: { backgroundColor: c.card, borderRadius: 14, padding: space.lg, gap: space.sm, borderWidth: 1, borderColor: c.border },
    heading: { color: c.text, fontSize: 17, fontWeight: '700' },
    title: { color: c.text, fontSize: 24, fontWeight: '800' },
    body: { color: c.text, fontSize: 15 },
    muted: { color: c.muted, fontSize: 13 },
    btn: { borderRadius: 10, paddingVertical: 12, paddingHorizontal: space.lg, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
    btnText: { fontSize: 15, fontWeight: '700' },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    chip: { borderRadius: 999, borderWidth: 1, paddingVertical: 8, paddingHorizontal: 14, minHeight: 44, justifyContent: 'center' },
    label: { color: c.muted, fontSize: 13, fontWeight: '600' },
    input: { color: c.text, backgroundColor: c.bg, borderWidth: 1, borderColor: c.border, borderRadius: 10, paddingHorizontal: space.md, paddingVertical: 10, fontSize: 16, minHeight: 44 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 36 },
    track: { height: 8, borderRadius: 4, backgroundColor: c.track, overflow: 'hidden' },
    box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  });

/** The number pad on iPhone has no Return key, so every field gets a Done bar above the keyboard. */
const DONE_BAR_ID = 'fuel-done-bar';

export function Screen({ children }: { children: ReactNode }) {
  const s = useThemedStyles(makeStyles);
  const colors = useColors();
  return (
    <>
      <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        {children}
      </ScrollView>
      {Platform.OS === 'ios' ? (
        <InputAccessoryView nativeID={DONE_BAR_ID}>
          <View style={{ backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border, flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: space.lg, paddingVertical: 6 }}>
            <Pressable role="button" accessibilityLabel="Done" onPress={() => Keyboard.dismiss()} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}>
              <Text style={{ color: colors.primaryDark, fontSize: 17, fontWeight: '700' }}>Done</Text>
            </Pressable>
          </View>
        </InputAccessoryView>
      ) : null}
    </>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useThemedStyles(makeStyles);
  return <View style={[s.card, style]}>{children}</View>;
}

export const Title = ({ children }: { children: ReactNode }) => <Text role="heading" style={useThemedStyles(makeStyles).title}>{children}</Text>;
export const Heading = ({ children }: { children: ReactNode }) => <Text role="heading" style={useThemedStyles(makeStyles).heading}>{children}</Text>;
export const Body = ({ children }: { children: ReactNode }) => <Text style={useThemedStyles(makeStyles).body}>{children}</Text>;
export const Muted = ({ children }: { children: ReactNode }) => <Text style={useThemedStyles(makeStyles).muted}>{children}</Text>;

/** `name` is what screen readers say when the label is only a symbol. */
export function Btn({ label, name, onPress, variant = 'primary', disabled }: { label: string; name?: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger'; disabled?: boolean }) {
  const s = useThemedStyles(makeStyles);
  const c = useColors();
  const bg = variant === 'primary' ? c.primary : 'transparent';
  const fg = variant === 'primary' ? c.onPrimary : variant === 'danger' ? c.danger : c.primaryDark;
  const border = variant === 'primary' ? c.primary : variant === 'danger' ? c.danger : c.border;
  return (
    <Pressable role="button" accessibilityLabel={name ?? label} disabled={disabled} onPress={onPress} style={[s.btn, { backgroundColor: bg, borderWidth: 1, borderColor: border, opacity: disabled ? 0.5 : 1 }]}>
      <Text style={[s.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={useThemedStyles(makeStyles).chipRow}>{children}</View>;
}

/** One choice out of several. */
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const s = useThemedStyles(makeStyles);
  const c = useColors();
  return (
    <Pressable role="radio" aria-checked={selected} accessibilityLabel={label} onPress={onPress} style={[s.chip, { backgroundColor: selected ? c.primary : 'transparent', borderColor: selected ? c.primary : c.border }]}>
      <Text style={{ color: selected ? c.onPrimary : c.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, ...rest }: { label: string } & TextInputProps) {
  const s = useThemedStyles(makeStyles);
  const c = useColors();
  return (
    <View style={{ gap: 4 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={c.muted} style={s.input} inputAccessoryViewID={Platform.OS === 'ios' ? DONE_BAR_ID : undefined} {...rest} />
    </View>
  );
}

export function Toggle({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const s = useThemedStyles(makeStyles);
  const c = useColors();
  return (
    <Pressable role="checkbox" aria-checked={value} aria-disabled={disabled} accessibilityLabel={label} disabled={disabled} onPress={() => onChange(!value)} style={[s.row, { opacity: disabled ? 0.45 : 1 }]}>
      <Text style={s.body}>{label}</Text>
      <View style={[s.box, { borderColor: value ? c.primary : c.border, backgroundColor: value ? c.primary : 'transparent' }]}>
        {value ? <Text style={{ color: c.onPrimary, fontWeight: '800' }}>✓</Text> : null}
      </View>
    </Pressable>
  );
}

export function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  const s = useThemedStyles(makeStyles);
  const pct = max > 0 ? Math.min(value / max, 1) * 100 : 0;
  return (
    <View style={s.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: Math.max(max, 0), now: Math.min(value, max) }}>
      <View style={{ width: `${pct}%`, height: '100%', backgroundColor: color }} />
    </View>
  );
}

export function Row({ children, onPress, label, hint }: { children: ReactNode; onPress?: () => void; label?: string; hint?: string }) {
  const s = useThemedStyles(makeStyles);
  if (onPress) return <Pressable role="button" accessibilityLabel={label} accessibilityHint={hint} onPress={onPress} style={[s.row, { minHeight: 44 }]}>{children}</Pressable>;
  return <View style={s.row}>{children}</View>;
}

