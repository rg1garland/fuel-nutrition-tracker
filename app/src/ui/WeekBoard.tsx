import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { weekDates, WEEKDAYS, weekdayOf } from '../core/trainingPlan';
import { shiftWeek, weekBoard } from '../core/weekBoard';
import { useUnits } from '../lib/units';
import { fmtDistance } from '../core/units';
import { useStore } from '../store';
import { Body, Btn, Card, Chip, ChipRow, Heading, Muted, Row } from './components';
import { useColors } from './theme';
import { sportColor, sportGroup, sportRank } from './sportColors';
import { todayKey } from './trainShared';

const shortDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

function WeekArrow({ label, glyph, onPress }: { label: string; glyph: string; onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable role="button" accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.text, fontSize: 28, lineHeight: 30 }}>{glyph}</Text>
    </Pressable>
  );
}

/**
 * One week of workouts, Monday to Sunday: a column chart of minutes per day, then a list per day like the
 * meal rows on Today. When editable, a workout can be moved to another day of the week.
 */
export function WeekBoard({ anchor, editable }: { anchor?: string; editable: boolean }) {
  const colors = useColors();
  const today = todayKey();
  const [shown, setShown] = useState(anchor ?? today);
  const [moving, setMoving] = useState<string | null>(null);
  const workouts = useStore((s) => s.workouts);
  const trainingPlan = useStore((s) => s.trainingPlan);
  const weightKg = useStore((s) => s.profile?.weightKg);
  const moveWorkout = useStore((s) => s.moveWorkout);
  const removeWorkout = useStore((s) => s.removeWorkout);
  const system = useUnits((s) => s.system);

  const days = useMemo(() => weekBoard(shown, trainingPlan, workouts, today, weightKg), [shown, trainingPlan, workouts, today, weightKg]);
  const dates = weekDates(shown);
  const max = Math.max(60, ...days.map((d) => Math.max(d.actualMin, d.plannedMin)));
  const totalMin = days.reduce((a, d) => a + d.actualMin, 0);
  const totalKcal = days.reduce((a, d) => a + d.actualKcal, 0);
  const CHART_H = 88;
  // Minutes per sport for each day, stacked in a fixed order so a sport sits in the same place every day.
  const segments = (d: (typeof days)[number]) => {
    const by = new Map<string, number>();
    for (const w of d.workouts) by.set(sportGroup(w.sport), (by.get(sportGroup(w.sport)) ?? 0) + w.durationSec / 60);
    return [...by.entries()].sort((a, b) => sportRank(a[0]) - sportRank(b[0]));
  };
  const present = [...new Set(days.flatMap((d) => d.workouts.map((w) => sportGroup(w.sport))))].sort((a, b) => sportRank(a) - sportRank(b));

  return (
    <Card>
      <Row>
        <WeekArrow label="Previous week" glyph="‹" onPress={() => { setShown(shiftWeek(shown, -1)); setMoving(null); }} />
        <Heading>{`${shortDate(dates[0])} – ${shortDate(dates[6])}`}</Heading>
        <WeekArrow label="Next week" glyph="›" onPress={() => { setShown(shiftWeek(shown, 1)); setMoving(null); }} />
      </Row>
      <Muted>{`Workouts this week: ${totalMin} min${totalKcal ? ` · ${totalKcal} kcal` : ''}`}</Muted>

      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-end' }}>
        {days.map((d) => {
          const name = WEEKDAYS[weekdayOf(d.date)];
          const planned = Math.round((d.plannedMin / max) * CHART_H);
          const done = Math.round((d.actualMin / max) * CHART_H);
          return (
            <View key={d.date} accessible accessibilityRole="image" accessibilityLabel={`${name}: ${d.actualMin} min done${d.plannedMin ? `, ${d.plannedMin} min planned` : ''}`} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <Text style={{ color: colors.muted, fontSize: 11 }}>{d.actualMin || d.plannedMin ? String(d.actualMin || d.plannedMin) : ''}</Text>
              <View style={{ height: CHART_H, width: '100%', justifyContent: 'flex-end' }}>
                {planned > 0 ? <View style={{ position: 'absolute', bottom: 0, width: '100%', height: planned, borderWidth: 1.5, borderColor: colors.muted, borderStyle: 'dashed', borderRadius: 6 }} /> : null}
                {done > 0 ? (
                  <View style={{ width: '100%', height: done, borderRadius: 6, overflow: 'hidden', flexDirection: 'column-reverse', gap: 1 }}>
                    {segments(d).map(([sport, min]) => (
                      <View key={sport} style={{ width: '100%', flex: min, backgroundColor: sportColor(sport, colors) }} />
                    ))}
                  </View>
                ) : null}
                {planned === 0 && done === 0 ? <View style={{ width: '100%', height: 3, backgroundColor: colors.track, borderRadius: 2 }} /> : null}
              </View>
              <Text style={{ color: d.date === today ? colors.text : colors.muted, fontSize: 12, fontWeight: d.date === today ? '800' : '500' }}>{name}</Text>
            </View>
          );
        })}
      </View>
      {present.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {present.map((sport) => (
            <View key={sport} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: sportColor(sport, colors) }} />
              <Muted>{sport}</Muted>
            </View>
          ))}
        </View>
      ) : null}
      <Muted>Bars are workouts done, coloured by sport. Dashed outlines are what your weekly plan asks for.</Muted>

      {days.map((d) => {
        const name = WEEKDAYS[weekdayOf(d.date)];
        return (
          <View key={d.date} style={{ gap: 6, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
            <Row>
              <Heading>{`${name} ${shortDate(d.date)}${d.date === today ? ' · Today' : ''}`}</Heading>
              <Muted>{d.actualMin ? `${d.actualMin} min${d.actualKcal ? ` · ${d.actualKcal} kcal` : ''}` : d.plannedMin ? `${d.plannedMin} min planned` : 'Rest'}</Muted>
            </Row>
            {d.workouts.map((w) => {
              const line = `${w.sport} · ${Math.round(w.durationSec / 60)} min${w.distanceM ? ` · ${fmtDistance(w.distanceM, system)}` : ''}${w.calories ? ` · ${w.calories} kcal` : ''}`;
              const dot = <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: sportColor(sportGroup(w.sport), colors) }} />;
              const lineRow = <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{dot}<Body>{line}</Body></View>;
              if (!editable) return <View key={w.id}>{lineRow}</View>;
              return (
                <View key={w.id} style={{ gap: 6 }}>
                  {lineRow}
                  {moving === w.id ? (
                    <ChipRow>
                      {dates.filter((x) => x !== d.date).map((x) => (
                        <Chip key={x} label={`To ${WEEKDAYS[weekdayOf(x)]} ${Number(x.slice(8))}`} selected={false} onPress={() => { moveWorkout(w.id, x); setMoving(null); }} />
                      ))}
                      <Chip label="Cancel" selected={false} onPress={() => setMoving(null)} />
                    </ChipRow>
                  ) : (
                    <>
                      <Row label={`Move ${w.sport} on ${name} to another day`} onPress={() => setMoving(w.id)}>
                        <Muted>Move to another day</Muted>
                      </Row>
                      <Btn label={`Remove ${w.sport} workout`} variant="secondary" onPress={() => removeWorkout(w.id)} />
                    </>
                  )}
                </View>
              );
            })}
            {d.workouts.length === 0 && d.planned.length > 0 ? <Muted>{`Planned: ${d.planned.map((s) => `${s.sport} ${s.durationMin} min (${s.intensity})`).join(', ')}`}</Muted> : null}
          </View>
        );
      })}
    </Card>
  );
}
