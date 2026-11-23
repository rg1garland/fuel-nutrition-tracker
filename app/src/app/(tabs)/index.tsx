import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { addDays, dateKey, dayTotals, entriesForDate, groupBySlot, percentOf, resolveEntries } from '../../core/calc';
import { dailyValues } from '../../core/dailyValues';
import { ENERGY_KINDS, ENERGY_LABEL, estimateExpenditure, fraction, remainingKcal, type EnergyKind } from '../../core/energy';
import { trainingKcalForGoal } from '../../core/trainingPlan';
import { NUTRIENT_BY_KEY } from '../../core/nutrients';
import { visibleMicroKeys } from '../../core/plans';
import { MEAL_SLOTS } from '../../core/types';
import { fmtMass } from '../../core/units';
import { fmt, prettyDate, SLOT_LABEL } from '../../lib/format';
import { isDayLocked, useDayView } from '../../lib/dayView';
import { useUnits } from '../../lib/units';
import { useDayTargets } from '../../lib/dayTargets';
import { usePlan } from '../../lib/plan';
import { useStore } from '../../store';
import { Bar, Body, Btn, Card, Chip, ChipRow, Heading, Muted, Row, Screen } from '../../ui/components';
import { Ring, RingWithCaption } from '../../ui/Rings';
import { useColors } from '../../ui/theme';

const PAGES = ['Energy summary', 'Macro summary'] as const;

/** Round icon-style button used for the day arrows and the summary pager. */
function Arrow({ label, glyph, onPress }: { label: string; glyph: string; onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable role="button" accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.text, fontSize: 28, lineHeight: 30 }}>{glyph}</Text>
    </Pressable>
  );
}

export default function Today() {
  const router = useRouter();
  const colors = useColors();
  const plan = usePlan();
  const { entries, foods, profile, priorityNutrients, workouts, trainingPlan, updateEntry } = useStore();
  const system = useUnits((s) => s.system);
  const [moving, setMoving] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  // Meals open on their own once they have food; a tap on the row overrides that.
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const todayKey = dateKey(new Date());
  // Which day and meal are shared with the Add button in the tab bar.
  const date = useDayView((s) => s.date);
  const selected = useDayView((s) => s.selected);
  const unlockedDate = useDayView((s) => s.unlockedDate);
  const setDate = useDayView((s) => s.setDate);
  const setSelected = useDayView((s) => s.setSelected);
  const unlock = useDayView((s) => s.unlock);
  const locked = isDayLocked(date, unlockedDate, todayKey);
  const goTo = (d: string) => { setDate(d); setMoving(null); setOpen({}); };

  const { targets, extraKcal } = useDayTargets(date);
  const resolved = useMemo(() => resolveEntries(entriesForDate(entries, date), foods), [entries, foods, date]);
  const totals = useMemo(() => dayTotals(resolved), [resolved]);
  const groups = useMemo(() => groupBySlot(resolved), [resolved]);
  const dv = useMemo(() => dailyValues(targets, profile), [targets, profile]);
  const micros = visibleMicroKeys(plan, priorityNutrients);
  const consumed = totals.calories ?? 0;
  const left = remainingKcal(targets.calories, consumed);
  const exerciseKcal = useMemo(() => trainingKcalForGoal(date, trainingPlan, workouts, todayKey, profile?.weightKg), [date, trainingPlan, workouts, todayKey, profile?.weightKg]);
  const spent = useMemo(() => estimateExpenditure(profile, exerciseKcal, consumed), [profile, exerciseKcal, consumed]);
  const kindColor: Record<EnergyKind, string> = { resting: colors.protein, activity: colors.carbs, exercise: colors.calories, digestion: colors.fat };

  return (
    <Screen>
      <Row>
        <Arrow label="Previous day" glyph="‹" onPress={() => goTo(addDays(date, -1))} />
        <Heading>{prettyDate(date, todayKey)}</Heading>
        <Arrow label="Next day" glyph="›" onPress={() => goTo(addDays(date, 1))} />
      </Row>

      <Card>
        <Row>
          <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '700', letterSpacing: 0.8 }}>{PAGES[page].toUpperCase()}</Text>
          <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '700', letterSpacing: 0.8 }}>{`GOAL ${fmt(targets.calories)} KCAL`}</Text>
        </Row>

        {page === 0 ? (
          <>
            <View style={{ flexDirection: 'row', gap: 4, paddingVertical: 6 }}>
              <RingWithCaption caption="Consumed">
                <Ring label={`Consumed ${fmt(consumed)} kcal`} value={fmt(consumed)} unit="kcal" segments={[{ fraction: fraction(consumed, targets.calories), color: colors.calories }]} />
              </RingWithCaption>
              <RingWithCaption caption="Expended">
                <Ring
                  label={spent ? `Expended ${spent.total} kcal` : 'Expended: add your details in Settings'}
                  value={spent ? String(spent.total) : '—'}
                  unit="kcal"
                  segments={spent ? ENERGY_KINDS.map((k) => ({ fraction: spent[k] / spent.total, color: kindColor[k] })) : []}
                />
              </RingWithCaption>
              <RingWithCaption caption={left >= 0 ? 'Remaining' : 'Over'}>
                <Ring
                  label={left >= 0 ? `Remaining ${left} kcal` : `Over by ${-left} kcal`}
                  value={String(Math.abs(left))}
                  unit="kcal"
                  segments={[{ fraction: left >= 0 ? fraction(left, targets.calories) : 1, color: left >= 0 ? colors.carbs : colors.danger }]}
                />
              </RingWithCaption>
            </View>
            {spent ? (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 }}>
                  {ENERGY_KINDS.map((k) => (
                    <View key={k} style={{ width: '50%', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: kindColor[k] }} />
                      <View>
                        <Muted>{ENERGY_LABEL[k]}</Muted>
                        <Body>{`${spent[k]} kcal`}</Body>
                      </View>
                    </View>
                  ))}
                </View>
                <Muted>A rough estimate from your details, today's workouts and what you have eaten.</Muted>
              </View>
            ) : (
              <Muted>Add your age, height and weight in Settings to see what you burn each day.</Muted>
            )}
            {extraKcal > 0 ? <Muted>{`Goal includes +${extraKcal} kcal for training today.`}</Muted> : null}
          </>
        ) : (
          <View style={{ flexDirection: 'row', gap: 4, paddingVertical: 6 }}>
            {(
              [['Protein', 'protein', colors.protein], ['Carbs', 'carbs', colors.carbs], ['Fat', 'fat', colors.fat]] as const
            ).map(([label, key, color]) => (
              <RingWithCaption key={key} caption={label}>
                <Ring label={`${label} ${fmt(totals[key])} of ${fmt(targets[key])} g`} value={fmt(totals[key])} unit={`of ${fmt(targets[key])} g`} segments={[{ fraction: fraction(totals[key] ?? 0, targets[key]), color }]} />
              </RingWithCaption>
            ))}
          </View>
        )}

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
          <Arrow label="Previous summary" glyph="‹" onPress={() => setPage((page + PAGES.length - 1) % PAGES.length)} />
          {PAGES.map((p, i) => (
            <View key={p} style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: i === page ? colors.text : colors.track }} />
          ))}
          <Arrow label="Next summary" glyph="›" onPress={() => setPage((page + 1) % PAGES.length)} />
        </View>
      </Card>

      {date < todayKey ? (
        <Card>
          {locked ? (
            <>
              <Body>This day is over, so it is locked.</Body>
              <Btn label="Unlock this day" variant="secondary" onPress={() => unlock(date)} />
            </>
          ) : (
            <Muted>This day is unlocked. It locks again when you go to another day.</Muted>
          )}
        </Card>
      ) : null}
      {date !== todayKey ? <Btn label="Back to today" variant="secondary" onPress={() => goTo(todayKey)} /> : null}

      {MEAL_SLOTS.map((slot) => {
        const kcal = groups[slot].reduce((a, r) => a + (r.nutrients.calories ?? 0), 0);
        const expanded = open[slot] ?? groups[slot].length > 0;
        const isSelected = selected === slot && !locked;
        return (
          <Card key={slot} style={isSelected ? { borderLeftWidth: 4, borderLeftColor: colors.primary } : undefined}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              {locked ? null : (
                <Pressable
                  role="button"
                  accessibilityLabel={`Add to ${SLOT_LABEL[slot]}`}
                  onPress={() => { setSelected(slot); router.push({ pathname: '/add-food', params: { date, slot } }); }}
                  style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ color: colors.onPrimary, fontSize: 24, lineHeight: 26, fontWeight: '700' }}>+</Text>
                </Pressable>
              )}
              <Pressable
                role="button"
                accessibilityLabel={`Select ${SLOT_LABEL[slot]}`}
                aria-expanded={expanded}
                onPress={() => { if (!locked) setSelected(slot); setOpen({ ...open, [slot]: !expanded }); }}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingLeft: 8, gap: 8 }}
              >
                <View style={{ flex: 1 }}>
                  <Heading>{SLOT_LABEL[slot]}</Heading>
                  {isSelected ? <Muted>Adding here</Muted> : null}
                </View>
                <Muted>{`${fmt(kcal)} kcal`}</Muted>
                <Text style={{ color: colors.muted, fontSize: 18 }}>{expanded ? '⌃' : '⌄'}</Text>
              </Pressable>
            </View>
            {expanded && groups[slot].length === 0 ? <Muted>Nothing yet.</Muted> : null}
            {expanded ? groups[slot].map((r) => {
              const body = (
                <>
                  <View style={{ flex: 1 }}>
                    <Body>{r.food.name}</Body>
                    <Muted>{`${fmtMass(r.entry.grams, system)}${r.entry.mealName ? ` · ${r.entry.mealName}` : ''}`}</Muted>
                  </View>
                  <Muted>{`${fmt(r.nutrients.calories)} kcal`}</Muted>
                </>
              );
              if (locked) return <Row key={r.entry.id}>{body}</Row>;
              return (
                <View key={r.entry.id} style={{ gap: 6 }}>
                  <Row label={`Edit ${r.food.name}`} onPress={() => router.push({ pathname: '/food/[id]', params: { id: r.food.id, entry: r.entry.id } })}>{body}</Row>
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
              );
            }) : null}
          </Card>
        );
      })}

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
