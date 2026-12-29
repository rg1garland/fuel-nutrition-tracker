import type { ReactNode } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { RING_TEXT_MAX, ringLayout } from '../lib/ringLayout';
import { useColors } from './theme';

const useRingLayout = () => { const { width, fontScale } = useWindowDimensions(); return ringLayout(width, fontScale); };

export interface RingSegment { fraction: number; color: string }

/**
 * A circle that fills clockwise from the top. One segment makes a progress ring; several make a split ring
 * (used for the kinds of energy spent). The centre holds the number and unit. Drawn with SVG so it looks
 * the same on iPhone, Android and the web.
 */
export function Ring({ stroke = 11, segments, value, unit, label }: { stroke?: number; segments: RingSegment[]; value: string; unit?: string; label: string }) {
  const colors = useColors();
  const { size } = useRingLayout();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  // A hairline gap between split segments so neighbours stay distinct without relying on colour alone.
  const gap = segments.length > 1 ? 2 : 0;
  let used = 0;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }} aria-hidden>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.track} strokeWidth={stroke} fill="none" />
        {segments.map((s, i) => {
          const len = Math.max(0, s.fraction * c - (s.fraction > 0 ? gap : 0));
          if (len <= 0) return null;
          const start = used * c;
          used += s.fraction;
          return (
            <Circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={s.color}
              strokeWidth={stroke}
              fill="none"
              strokeDasharray={`${len} ${c - len}`}
              strokeDashoffset={-start}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          );
        })}
      </Svg>
      <Text maxFontSizeMultiplier={RING_TEXT_MAX} style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>{value}</Text>
      {unit ? <Text maxFontSizeMultiplier={RING_TEXT_MAX} style={{ color: colors.muted, fontSize: 12 }}>{unit}</Text> : null}
    </View>
  );
}

/** Rings side by side, or two to a row at large text sizes. */
export function RingRow({ children }: { children: ReactNode }) {
  const { wrap } = useRingLayout();
  return <View style={{ flexDirection: 'row', flexWrap: wrap ? 'wrap' : 'nowrap', justifyContent: 'center', columnGap: 4, rowGap: 12, paddingVertical: 6 }}>{children}</View>;
}

export function RingWithCaption({ caption, children }: { caption: string; children: ReactNode }) {
  const colors = useColors();
  const { wrap } = useRingLayout();
  return (
    <View style={{ ...(wrap ? { width: '49%' } : { flex: 1 }), alignItems: 'center', gap: 6 }}>
      {children}
      <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600', textAlign: 'center' }}>{caption}</Text>
    </View>
  );
}
