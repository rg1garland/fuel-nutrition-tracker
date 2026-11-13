import type { Intensity } from './trainingPlan';

export interface PrepStep {
  when: string;
  text: string;
}

export interface SessionFuel {
  /** True when ordinary meals are enough. */
  light: boolean;
  steps: PrepStep[];
}

const r5 = (n: number) => Math.round(n / 5) * 5;
const range = (lo: number, hi: number) => (r5(lo) === r5(hi) ? `${r5(lo)}` : `${r5(lo)} to ${r5(hi)}`);

/**
 * General sports-nutrition ranges for planning, written for healthy adults, not medical advice. They follow common
 * consensus guidance (carbohydrate before, during and after longer or harder sessions; protein afterward). A sports
 * dietitian should review them before launch. Individual needs differ.
 */
export function fuelForSession(durationMin: number, intensity: Intensity, weightKg = 70): SessionFuel {
  const long = durationMin >= 60 || (intensity === 'hard' && durationMin >= 40);
  if (!long) {
    return {
      light: true,
      steps: [
        { when: 'Before', text: 'Normal meals are enough. A small snack 1 to 2 hours before is fine if you feel hungry.' },
        { when: 'During', text: 'Water is enough.' },
        { when: 'After', text: 'Eat your next regular meal. Include some protein.' },
      ],
    };
  }
  const steps: PrepStep[] = [];
  if (durationMin >= 90) {
    steps.push({ when: 'Day before', text: `Eat a bit more carbohydrate than usual, around ${range(6 * weightKg, 8 * weightKg)} g across the day.` });
  }
  steps.push({ when: '2 to 3 hours before', text: `A meal with about ${range(1 * weightKg, 2 * weightKg)} g of carbohydrate, low in fat and fiber. Drink a glass or two of water with it.` });
  if (durationMin >= 75) {
    const perHour = durationMin > 150 ? '60 to 90' : '30 to 60';
    steps.push({ when: 'During', text: `About ${perHour} g of carbohydrate per hour (drink mix, gels or chews), plus fluids to thirst. Practice this in training, not on race day.` });
  } else {
    steps.push({ when: 'During', text: 'Water. Carbohydrate is optional for sessions this length.' });
  }
  steps.push({ when: 'Within 2 hours after', text: `About ${range(0.25 * weightKg, 0.3 * weightKg)} g of protein with ${range(1 * weightKg, 1.2 * weightKg)} g of carbohydrate, then your regular meals.` });
  return { light: false, steps };
}

/** Eating guidance for the one or two days before a race. */
export function raceCarbPlan(durationMin: number | undefined, weightKg = 70): string {
  if (durationMin === undefined) return 'Add your expected finish time to this race for fueling advice.';
  if (durationMin < 90) return 'For an event under 90 minutes, eat normally and add a carb-rich meal the evening before.';
  return `For an event over 90 minutes, raise carbohydrate for the day or two before, to about ${range(7 * weightKg, 10 * weightKg)} g a day. Keep the foods familiar and lower in fiber.`;
}
