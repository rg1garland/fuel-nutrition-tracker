import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { addDays, dateKey, dayTotals, entriesForDate, groupBySlot, percentOf, resolveEntries } from '../../core/calc';
import { dailyValues } from '../../core/dailyValues';
import { NUTRIENT_BY_KEY } from '../../core/nutrients';
import { visibleMicroKeys } from '../../core/plans';
import { MEAL_SLOTS } from '../../core/types';
import { fmtMass } from '../../core/units';
import { fmt, prettyDate, SLOT_LABEL } from '../../lib/format';
import { useUnits } from '../../lib/units';
import { useDayTargets } from '../../lib/dayTargets';
import { usePlan } from '../../lib/plan';
import { useStore } from '../../store';
import { Bar, Body, Btn, Card, Chip, ChipRow, Heading, Muted, Row, Screen } from '../../ui/components';
import { useColors } from '../../ui/theme';

export default function Today() {
  const router = useRouter();
  const colors = useColors();
  const plan = usePlan();
  const { entries, foods, profile, priorityNutrients, updateEntry } = useStore();
  const system = useUnits((s) => s.system);
  const [moving, setMoving] = useState<string | null>(null);
  const todayKey = dateKey(new Date());
  const [date, setDate] = useState(todayKey);

  const { targets, extraKcal } = useDayTargets(date);
  const resolved = useMemo(() => resolveEntries(entriesForDate(entries, date), foods), [entries, foods, date]);
  const totals = useMemo(() => dayTotals(resolved), [resolved]);
  const groups = useMemo(() => groupBySlot(resolved), [resolved]);
  const dv = useMemo(() => dailyValues(targets, profile), [targets, profile]);
  const micros = visibleMicroKeys(plan, priorityNutrients);
  const left = Math.round(targets.calories - (totals.calories ?? 0));

  return (
    <Screen>
      <Row>
        <Btn label="Previous day" variant="secondary" onPress={() => setDate(addDays(date, -1))} />
        <Heading>{prettyDate(date, todayKey)}</Heading>
        <Btn label="Next day" variant="secondary" onPress={() => setDate(addDays(date, 1))} />
      </Row>

      <Card>
        <Row>
          <Heading>Calories</Heading>
          <Body>{`${fmt(totals.calories)} / ${fmt(targets.calories)} kcal`}</Body>
        </Row>
        <Bar value={totals.calories ?? 0} max={targets.calories} color={colors.calories} />
        <Muted>{left >= 0 ? `${left} kcal left` : `${-left} kcal over`}</Muted>
        {extraKcal > 0 ? <Muted>{`Includes +${extraKcal} kcal for training today.`}</Muted> : null}
        {(
          [['Protein', 'protein', colors.protein], ['Carbs', 'carbs', colors.carbs], ['Fat', 'fat', colors.fat]] as const
        ).map(([label, key, color]) => (
          <View key={key} style={{ gap: 4 }}>
            <Row>
              <Body>{label}</Body>
              <Muted>{`${fmt(totals[key])} / ${fmt(targets[key])} g`}</Muted>
            </Row>
            <Bar value={totals[key] ?? 0} max={targets[key]} color={color} />
          </View>
        ))}
      </Card>

      {resolved.length === 0 ? (
        <Card>
          <Body>Nothing logged for this day yet.</Body>
          <Btn label="Add your first food" onPress={() => router.push('/add')} />
        </Card>
      ) : (
        MEAL_SLOTS.filter((s) => groups[s].length > 0).map((slot) => (
          <Card key={slot}>
            <Row>
              <Heading>{SLOT_LABEL[slot]}</Heading>
              <Muted>{`${fmt(groups[slot].reduce((a, r) => a + (r.nutrients.calories ?? 0), 0))} kcal`}</Muted>
            </Row>
            {groups[slot].map((r) => (
              <View key={r.entry.id} style={{ gap: 6 }}>
                <Row label={`Edit ${r.food.name}`} onPress={() => router.push({ pathname: '/food/[id]', params: { id: r.food.id, entry: r.entry.id } })}>
                  <View style={{ flex: 1 }}>
                    <Body>{r.food.name}</Body>
                    <Muted>{`${fmtMass(r.entry.grams, system)}${r.entry.mealName ? ` · ${r.entry.mealName}` : ''}`}</Muted>
                  </View>
                  <Muted>{`${fmt(r.nutrients.calories)} kcal`}</Muted>
                </Row>
                {moving === r.entry.id ? (
                  <ChipRow>
                    {MEAL_SLOTS.filter((x) => x !== slot).map((x) => (
                      <Chip key={x} label={`To ${SLOT_LABEL[x]}`} selected={false} onPress={() => { updateEntry(r.entry.id, { slot: x }); setMoving(null); }} />
                    ))}
                    <Chip label="Cancel" selected={false} onPress={() => setMoving(null)} />
                  </ChipRow>
                ) : (
                  <Row label={`Move ${r.food.name} to another meal`} onPress={() => setMoving(r.entry.id)}>
                    <Muted>Move to another meal</Muted>
                  </Row>
                )}
              </View>
            ))}
          </Card>
        ))
      )}

      <Card>
        <Heading>Vitamins and minerals</Heading>
        <Muted>{profile ? 'Compared with daily amounts for your age and sex.' : 'Compared with standard daily values. Add your details in Settings to personalize them.'}</Muted>
        {micros.map((k) => {
          const info = NUTRIENT_BY_KEY[k];
          const have = totals[k];
          const pct = percentOf(have, dv[k]);
          return (
            <View key={k} style={{ gap: 4 }}>
              <Row>
                <Body>{info.label}</Body>
                <Muted>{have === undefined ? 'not counted' : `${fmt(have)} ${info.unit}${pct === null ? '' : ` · ${pct}%`}`}</Muted>
              </Row>
              {have !== undefined && dv[k] ? <Bar value={have} max={dv[k]!} color={colors.primary} /> : null}
            </View>
          );
        })}
        {plan === 'free' ? <Muted>The Free plan shows a core set. Pick the ones you watch in Settings.</Muted> : null}
      </Card>
    </Screen>
  );
}
