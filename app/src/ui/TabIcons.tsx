import { View } from 'react-native';

/** Four outline icons drawn the same way (2.5 px strokes, 24 px box) so the tab bar reads as one set. No icon library needed. */
const STROKE = 2.5;

export function TodayIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: STROKE, borderColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      </View>
    </View>
  );
}

export function ReportIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 24, height: 24, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 3 }}>
      {[11, 20, 15].map((h, i) => <View key={i} style={{ width: 5, height: h, borderRadius: 2, backgroundColor: color }} />)}
    </View>
  );
}

export function TrainIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'flex-end' }}>
      <View style={{ position: 'absolute', top: 0, width: 8, height: STROKE, borderRadius: 1, backgroundColor: color }} />
      <View style={{ width: 21, height: 21, borderRadius: 11, borderWidth: STROKE, borderColor: color, alignItems: 'center', justifyContent: 'flex-start' }}>
        <View style={{ marginTop: 3, width: STROKE, height: 7, borderRadius: 1, backgroundColor: color }} />
      </View>
    </View>
  );
}

/** Three sliders. Reads as "settings" and matches the stroke weight of the others. */
export function SettingsIcon({ color, fill }: { color: string; fill: string }) {
  const rows: Array<[number, number]> = [[3, 3], [10, 12], [17, 6]];
  return (
    <View style={{ width: 24, height: 24 }}>
      {rows.map(([top, left], i) => (
        <View key={i}>
          <View style={{ position: 'absolute', top: top + 2, left: 1, width: 22, height: STROKE, borderRadius: 1, backgroundColor: color }} />
          <View style={{ position: 'absolute', top, left, width: 7, height: 7, borderRadius: 4, borderWidth: STROKE, borderColor: color, backgroundColor: fill }} />
        </View>
      ))}
    </View>
  );
}
