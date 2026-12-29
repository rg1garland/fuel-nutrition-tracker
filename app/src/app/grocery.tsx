import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import { addDays, dateKey } from '../core/calc';
import { dailyValues } from '../core/dailyValues';
import { formatQuantity, groceryCsv, groceryProductSource, groceryText, groupByAisle, packageCount, weeklyGroceryNutrition } from '../core/grocery';
import { NUTRIENT_BY_KEY, type NutrientKey } from '../core/nutrients';
import { visibleMicroKeys } from '../core/plans';
import { averageTargetsForDates } from '../core/trainingTargets';
import type { Food, Quantity } from '../core/types';
import { fmt, parseNumber } from '../lib/format';
import { FoodApiError, searchFoods } from '../lib/foodApi';
import { usePlan } from '../lib/plan';
import { useUnits } from '../lib/units';
import { useStore } from '../store';
import { Bar, Body, Btn, Card, Chip, ChipRow, Field, Heading, Muted, Row, Screen, Toggle, Title } from '../ui/components';
import { useColors } from '../ui/theme';

const QUICK_UNITS = ['g', 'kg', 'oz', 'lb', 'ml', 'l', 'cup', 'each', 'can', 'package'];

type QuantityDraft = { amount: string; unit: string };

export default function Grocery() {
  const router = useRouter();
  const colors = useColors();
  const system = useUnits((s) => s.system);
  const plan = usePlan();
  const {
    meals, groceryItems, targets, profile, priorityNutrients, workouts, trainingPlan,
    addGroceryItem, addMealToGrocery, updateGroceryAmount,
    toggleGroceryItem, removeGroceryItem, setGroceryProduct, setGroceryPackageSize, clearCheckedGroceryItems,
  } = useStore();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('1');
  const [unit, setUnit] = useState(system === 'us' ? 'oz' : 'g');
  const [editing, setEditing] = useState<QuantityDraft & { id: string } | null>(null);
  const [packageDrafts, setPackageDrafts] = useState<Record<string, QuantityDraft>>({});
  const [suggestions, setSuggestions] = useState<Record<string, Food[]>>({});
  const [searching, setSearching] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [sharePreview, setSharePreview] = useState<string | null>(null);

  const addManual = () => {
    const parsedAmount = parseNumber(amount);
    if (!name.trim() || parsedAmount === undefined || parsedAmount <= 0 || !unit.trim()) {
      setNotice('Enter an item, a positive amount and a unit.');
      return;
    }
    if (!addGroceryItem(name, parsedAmount, unit)) {
      setNotice('The item could not be added.');
      return;
    }
    setName('');
    setAmount('1');
    setNotice(null);
  };

  const addSavedMeal = (mealId: string, mealName: string) => {
    const count = addMealToGrocery(mealId);
    setNotice(count ? `Added ingredients from ${mealName}.` : `No saved ingredients were available in ${mealName}.`);
  };

  const findProducts = async (itemId: string, itemName: string) => {
    setSearching(itemId);
    setErrors((previous) => ({ ...previous, [itemId]: '' }));
    try {
      const result = await searchFoods(itemName);
      const products = result.foods.filter((food) => food.source === 'off' || food.quality === 'label' || Boolean(food.brand)).slice(0, 5);
      setSuggestions((previous) => ({ ...previous, [itemId]: products }));
      if (result.partial) setErrors((previous) => ({ ...previous, [itemId]: 'Some food databases did not respond; these suggestions may be incomplete.' }));
      if (products.length === 0) setErrors((previous) => ({ ...previous, [itemId]: 'No purchasable database products matched. You can keep the list item without a product.' }));
    } catch (error) {
      setErrors((previous) => ({ ...previous, [itemId]: error instanceof FoodApiError ? error.message : 'Product search failed. Try again.' }));
    } finally {
      setSearching(null);
    }
  };

  const chooseProduct = (itemId: string, product: Food, fallbackUnit: string) => {
    setGroceryProduct(itemId, product);
    setPackageDrafts((previous) => ({
      ...previous,
      [itemId]: {
        amount: String(product.packageSize?.amount ?? ''),
        unit: product.packageSize?.unit ?? fallbackUnit,
      },
    }));
    setSuggestions((previous) => {
      const next = { ...previous };
      delete next[itemId];
      return next;
    });
  };

  const saveItemAmount = () => {
    if (!editing) return;
    const parsedAmount = parseNumber(editing.amount);
    if (parsedAmount === undefined || parsedAmount <= 0 || !editing.unit.trim()) {
      setNotice('Enter a positive amount and unit.');
      return;
    }
    updateGroceryAmount(editing.id, parsedAmount, editing.unit);
    setEditing(null);
    setNotice(null);
  };

  const savePackageSize = (itemId: string) => {
    const draft = packageDrafts[itemId];
    const parsedAmount = draft ? parseNumber(draft.amount) : undefined;
    if (parsedAmount === undefined || parsedAmount <= 0 || !draft?.unit.trim()) {
      setErrors((previous) => ({ ...previous, [itemId]: 'Enter the package contents from the label to calculate packages.' }));
      return;
    }
    const packageSize: Quantity = { amount: parsedAmount, unit: draft.unit.trim() };
    setGroceryPackageSize(itemId, packageSize);
    setErrors((previous) => ({ ...previous, [itemId]: '' }));
  };

  const shareText = async () => {
    const text = groceryText(groceryItems) || 'Your grocery list is empty.';
    if (Platform.OS === 'web') {
      setSharePreview(text);
      return;
    }
    try {
      await Share.share({ title: 'Fuel grocery list', message: text });
    } catch (error) {
      setNotice(error instanceof Error ? `Could not share the list: ${error.message}` : 'Could not share the list.');
    }
  };

  const exportCsv = async () => {
    const csv = groceryCsv(groceryItems);
    try {
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'fuel-grocery-list.csv';
        anchor.click();
        URL.revokeObjectURL(url);
        setNotice('CSV download started.');
        return;
      }
      if (!(await Sharing.isAvailableAsync())) throw new Error('File sharing is not available on this device.');
      const file = new File(Paths.cache, 'fuel-grocery-list.csv');
      file.create({ overwrite: true });
      await file.write(csv);
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Share grocery list' });
    } catch (error) {
      setNotice(error instanceof Error ? `Could not export CSV: ${error.message}` : 'Could not export CSV.');
    }
  };

  const grouped = groupByAisle(groceryItems);
  const nutrition = useMemo(() => weeklyGroceryNutrition(groceryItems), [groceryItems]);
  const todayKey = dateKey(new Date());
  const averageTargets = useMemo(() => {
    const days = Array.from({ length: nutrition.days }, (_, index) => addDays(todayKey, index));
    return averageTargetsForDates(targets, days, workouts, trainingPlan, plan, todayKey, profile?.weightKg);
  }, [nutrition.days, todayKey, trainingPlan, workouts, profile?.weightKg, targets, plan]);
  const goals = useMemo(() => dailyValues(averageTargets, profile), [averageTargets, profile]);
  const nutrientKeys: NutrientKey[] = ['calories', 'protein', 'carbs', 'fat', ...visibleMicroKeys(plan, priorityNutrients)];

  return (
    <Screen>
      <Row>
        <Btn label="Back" variant="secondary" onPress={() => router.back()} />
        <Title>Grocery list</Title>
      </Row>
      <Muted>Saved on this device. Amounts keep their own units; compatible units are combined automatically.</Muted>

      <Card>
        <Heading>Add an item</Heading>
        <Field label="Item name" value={name} onChangeText={setName} placeholder="Apples" />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Unit" value={unit} onChangeText={setUnit} placeholder="g, cup, each…" />
          </View>
        </View>
        <ChipRow>
          {QUICK_UNITS.map((choice) => <Chip key={choice} label={choice} selected={unit.toLowerCase() === choice} onPress={() => setUnit(choice)} />)}
        </ChipRow>
        <Btn label="Add item" onPress={addManual} />
      </Card>

      <Card>
        <Heading>Add from a saved meal</Heading>
        {meals.length === 0 ? <Muted>Save a meal first to add its ingredients here.</Muted> : meals.map((meal) => (
          <Row key={meal.id}>
            <Body>{meal.name}</Body>
            <Btn label={`Add ${meal.name}`} variant="secondary" onPress={() => addSavedMeal(meal.id, meal.name)} />
          </Row>
        ))}
        <Muted>Meal-plan import will be added when Fuel has a food meal planner. Training plans do not contain food items.</Muted>
      </Card>

      {notice ? <Text role="status" style={{ color: colors.muted }}>{notice}</Text> : null}
      {groceryItems.length > 0 ? (
        <Card>
          <Heading>{`Your list · ${groceryItems.length} ${groceryItems.length === 1 ? 'item' : 'items'}`}</Heading>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn label="Share text list" variant="secondary" onPress={shareText} />
            <Btn label="Export CSV" variant="secondary" onPress={() => void exportCsv()} />
          </View>
          {groceryItems.some((item) => item.checked) ? <Btn label="Remove checked items" variant="secondary" onPress={clearCheckedGroceryItems} /> : null}
        </Card>
      ) : <Card><Heading>Your list</Heading><Muted>Your grocery list is empty.</Muted></Card>}

      {groceryItems.length > 0 ? (
        <Card>
          <Heading>Weekly nutrition estimate</Heading>
          <Muted>{`Based on the amounts listed across the next ${nutrition.days} days; daily goals reflect scheduled or logged training adjustments. Package overage is not included.`}</Muted>
          {nutrientKeys.map((key) => {
            const info = NUTRIENT_BY_KEY[key];
            const weekTotal = nutrition.totals[key];
            const average = nutrition.dailyAverage[key];
            const goal = goals[key];
            return (
              <View key={key} style={{ gap: 4 }}>
                <Row>
                  <Body>{info.label}</Body>
                  <Muted>
                    {weekTotal === undefined || average === undefined
                      ? 'Not estimated'
                      : `Week ${fmt(weekTotal)} ${info.unit} · Avg ${fmt(average)} / ${fmt(goal)} ${info.unit}/day`}
                  </Muted>
                </Row>
                {average !== undefined && goal ? <Bar value={average} max={goal} color={colors.primary} /> : null}
              </View>
            );
          })}
          <Muted>{`${nutrition.estimatedItems} of ${groceryItems.length} items estimated.`}</Muted>
          {nutrition.unestimatedItems > 0 ? <Muted>Unestimated items need a food match and a weight-compatible amount. Nutrient records may omit some vitamins or minerals.</Muted> : null}
        </Card>
      ) : null}

      {sharePreview ? (
        <Card>
          <Heading>Copy or share this text</Heading>
          <Text selectable>{sharePreview}</Text>
          <Btn label="Close text preview" variant="secondary" onPress={() => setSharePreview(null)} />
        </Card>
      ) : null}

      {grouped.map(({ aisle, items }) => (
        <Card key={aisle}>
          <Heading>{aisle}</Heading>
          {items.map((item) => {
            const product = item.product;
            const packageSize = item.packageSize ?? product?.packageSize;
            const count = packageCount(item.quantity, packageSize);
            return (
              <View key={item.id} style={{ gap: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#7774' }}>
                <Toggle label={`${formatQuantity(item.quantity)} · ${item.name}`} value={item.checked} onChange={() => toggleGroceryItem(item.id)} />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Btn label="Edit amount" variant="secondary" onPress={() => setEditing({ id: item.id, amount: String(item.quantity.amount), unit: item.quantity.unit })} />
                  <Btn label="Find product" variant="secondary" disabled={searching === item.id} onPress={() => void findProducts(item.id, item.name)} />
                  <Btn label={`Remove ${item.name}`} variant="danger" onPress={() => removeGroceryItem(item.id)} />
                </View>

                {editing?.id === item.id ? (
                  <View style={{ gap: 8 }}>
                    <Field label="Amount" value={editing.amount} onChangeText={(value) => setEditing({ ...editing, amount: value })} keyboardType="decimal-pad" />
                    <Field label="Unit" value={editing.unit} onChangeText={(value) => setEditing({ ...editing, unit: value })} />
                    <Btn label="Save amount" onPress={saveItemAmount} />
                    <Btn label="Cancel amount edit" variant="secondary" onPress={() => setEditing(null)} />
                  </View>
                ) : null}

                {product ? (
                  <Card>
                    <Heading>Cart product</Heading>
                    <Body>{`${product.name}${product.brand ? ` · ${product.brand}` : ''}`}</Body>
                    <Muted>{`Source: ${groceryProductSource(product)}`}</Muted>
                    <Muted>{packageSize ? `Package size: ${formatQuantity(packageSize)}` : 'Package size was not supplied by the food database.'}</Muted>
                    {count !== null ? <Body>{`Buy ${count} ${count === 1 ? 'package' : 'packages'}`}</Body> : <Muted>Enter the product's net contents to calculate packages; serving size is not treated as package size.</Muted>}
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Field
                          label="Package amount"
                          value={packageDrafts[item.id]?.amount ?? (packageSize ? String(packageSize.amount) : '')}
                          onChangeText={(value) => setPackageDrafts((previous) => ({ ...previous, [item.id]: { amount: value, unit: previous[item.id]?.unit ?? packageSize?.unit ?? item.quantity.unit } }))}
                          keyboardType="decimal-pad"
                          placeholder="e.g. 500"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Field
                          label="Package unit"
                          value={packageDrafts[item.id]?.unit ?? packageSize?.unit ?? item.quantity.unit}
                          onChangeText={(value) => setPackageDrafts((previous) => ({ ...previous, [item.id]: { amount: previous[item.id]?.amount ?? String(packageSize?.amount ?? ''), unit: value } }))}
                        />
                      </View>
                    </View>
                    <Btn label="Save package size" variant="secondary" onPress={() => savePackageSize(item.id)} />
                  </Card>
                ) : null}

                {suggestions[item.id] ? (
                  <Card>
                    <Heading>Product suggestions</Heading>
                    {suggestions[item.id].length ? suggestions[item.id].map((suggestion) => (
                      <View key={suggestion.id} style={{ gap: 4 }}>
                        <Body>{`${suggestion.name}${suggestion.brand ? ` · ${suggestion.brand}` : ''}`}</Body>
                        <Muted>{suggestion.packageSize ? `Package ${formatQuantity(suggestion.packageSize)}` : 'Package size unavailable'}</Muted>
                        <Btn label={`Choose product ${suggestion.name}`} variant="secondary" onPress={() => chooseProduct(item.id, suggestion, item.quantity.unit)} />
                      </View>
                    )) : <Muted>No matching branded or Open Food Facts products were found.</Muted>}
                  </Card>
                ) : null}
                {errors[item.id] ? <Text role="status" style={{ color: colors.muted }}>{errors[item.id]}</Text> : null}
                {searching === item.id ? <Muted>Searching product databases…</Muted> : null}
              </View>
            );
          })}
        </Card>
      ))}
    </Screen>
  );
}
