import { Pressable, Text, View } from 'react-native';
import { nutrientsForGrams } from '../core/calc';
import { type Amount, TRUST_LABEL, servingKcal, servingText, trustOf, usualAmount } from '../core/foodList';
import type { Food } from '../core/types';
import { fmt } from '../lib/format';
import { amountText } from '../lib/quickLog';
import { useUnits } from '../lib/units';
import { Body, Muted, Row } from './components';
import { useColors } from './theme';

/**
 * A food in a list: its name, brand, amount and calories. Tap to see the full facts. The amount is what the person
 * logged last time, or the usual serving. With `onAdd` there is a plus that logs that amount straight away.
 */
export function FoodRow({ food, last, onPress, onAdd, addTo }: { food: Food; last?: Amount; onPress: () => void; onAdd?: (amount: Amount) => void; addTo?: string }) {
  const colors = useColors();
  const system = useUnits((s) => s.system);
  const size = last ? amountText(last, food.basis, system) : servingText(food);
  const details = `${food.brand ? `${food.brand} · ` : ''}${size} · ${TRUST_LABEL[trustOf(food)]}`;
  const calories = last ? nutrientsForGrams(food, last.grams).calories : servingKcal(food);
  const kcal = `${fmt(calories === undefined ? undefined : Math.round(calories))} kcal`;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ flex: 1 }}>
        <Row label={`Open ${food.name}, ${details.replaceAll(' · ', ', ')}, ${calories === undefined ? 'calories not listed' : kcal}`} hint="Shows nutrition facts and lets you add it" onPress={onPress}>
          <View style={{ flex: 1 }}>
            <Body>{food.name}</Body>
            <Muted>{details}</Muted>
          </View>
          <Muted>{kcal}</Muted>
        </Row>
      </View>
      {onAdd ? (
        <Pressable
          role="button"
          accessibilityLabel={`Quick add ${food.name}, ${size.replaceAll(' · ', ', ')}, to ${addTo}`}
          onPress={() => onAdd(usualAmount(food, last))}
          style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ color: colors.primaryDark, fontSize: 24, lineHeight: 26, fontWeight: '700' }} maxFontSizeMultiplier={1.4}>+</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
