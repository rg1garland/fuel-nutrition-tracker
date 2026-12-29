/** Measuring system a person picks. Everything is stored in metric (kg, cm, g, m); this only changes what they see and type. */
export type UnitSystem = 'us' | 'metric';

export const LB_PER_KG = 2.2046226218;
export const CM_PER_IN = 2.54;
export const G_PER_OZ = 28.349523125;
export const M_PER_MI = 1609.344;

const round = (n: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

export const weightUnit = (sys: UnitSystem) => (sys === 'us' ? 'lb' : 'kg');
export const heightUnit = (sys: UnitSystem) => (sys === 'us' ? 'in' : 'cm');
export const massUnit = (sys: UnitSystem) => (sys === 'us' ? 'oz' : 'g');

/** Body weight in kilograms to what the person sees, such as 180 (lb) or 81.6 (kg). */
export function weightFromKg(kg: number, sys: UnitSystem): number {
  return round(sys === 'us' ? kg * LB_PER_KG : kg, 1);
}
/** What the person typed back to kilograms. */
export function weightToKg(value: number, sys: UnitSystem): number {
  return round(sys === 'us' ? value / LB_PER_KG : value, 3);
}
export function heightFromCm(cm: number, sys: UnitSystem): number {
  return round(sys === 'us' ? cm / CM_PER_IN : cm, 1);
}
export function heightToCm(value: number, sys: UnitSystem): number {
  return round(sys === 'us' ? value * CM_PER_IN : value, 1);
}

/** Food amounts: grams are stored; ounces are shown in the US system. */
export function massFromGrams(g: number, sys: UnitSystem): number {
  return round(sys === 'us' ? g / G_PER_OZ : g, sys === 'us' ? 2 : 1);
}
export function massToGrams(value: number, sys: UnitSystem): number {
  return sys === 'us' ? value * G_PER_OZ : value;
}

export function fmtMass(g: number, sys: UnitSystem): string {
  const v = sys === 'us' ? round(g / G_PER_OZ, g / G_PER_OZ >= 10 ? 1 : 2) : Math.round(g);
  return `${v} ${massUnit(sys)}`;
}

export const ML_PER_FLOZ = 29.5735295625;

/** A food amount is grams, or millilitres when the food is measured by volume (`basis` is "ml"). */
type Basis = 'ml' | undefined;
export const amountUnit = (sys: UnitSystem, basis: Basis) => (basis === 'ml' ? (sys === 'us' ? 'fl oz' : 'ml') : massUnit(sys));
export const amountName = (sys: UnitSystem, basis: Basis) => (basis === 'ml' ? (sys === 'us' ? 'Fluid ounces' : 'Milliliters') : sys === 'us' ? 'Ounces' : 'Grams');
export const amountShown = (n: number, sys: UnitSystem, basis: Basis) => (basis === 'ml' && sys === 'us' ? round(n / ML_PER_FLOZ, 2) : massFromGrams(n, basis === 'ml' ? 'metric' : sys));
export const amountStored = (n: number, sys: UnitSystem, basis: Basis) => (basis === 'ml' ? (sys === 'us' ? n * ML_PER_FLOZ : n) : massToGrams(n, sys));

export function fmtAmount(n: number, sys: UnitSystem, basis: Basis): string {
  if (basis !== 'ml') return fmtMass(n, sys);
  const oz = n / ML_PER_FLOZ;
  return `${sys === 'us' ? round(oz, oz >= 10 ? 1 : 2) : Math.round(n)} ${amountUnit(sys, basis)}`;
}

export function fmtDistance(m: number, sys: UnitSystem): string {
  return sys === 'us' ? `${(m / M_PER_MI).toFixed(1)} mi` : `${(m / 1000).toFixed(1)} km`;
}

/** Ranges the profile accepts, in the person's own units, for error messages. */
export function profileRanges(sys: UnitSystem) {
  return {
    weight: [Math.ceil(weightFromKg(30, sys)), Math.floor(weightFromKg(400, sys))] as const,
    height: [Math.ceil(heightFromCm(120, sys)), Math.floor(heightFromCm(250, sys))] as const,
  };
}
