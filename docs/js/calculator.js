// Cálculo de necesidades calóricas con la fórmula de Mifflin-St Jeor.

export const ACTIVITY_FACTORS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

const LOSE_INTENSITY = { mild: 0.10, moderate: 0.20, aggressive: 0.25 };
const GAIN_INTENSITY = { mild: 0.05, moderate: 0.10, aggressive: 0.15 };

export function calcBMR({ sex, weightKg, heightCm, age }) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === 'male' ? base + 5 : base - 161;
}

export function calcTDEE(bmr, activityLevel) {
  return bmr * (ACTIVITY_FACTORS[activityLevel] || 1.2);
}

export function calcGoalCalories(tdee, goalType, intensity) {
  if (goalType === 'lose') {
    const pct = LOSE_INTENSITY[intensity] ?? 0.2;
    return tdee * (1 - pct);
  }
  if (goalType === 'gain') {
    const pct = GAIN_INTENSITY[intensity] ?? 0.1;
    return tdee * (1 + pct);
  }
  return tdee;
}

export function calcMacros(goalCalories, goalType, weightKg) {
  const proteinPerKg = goalType === 'lose' ? 2.2 : goalType === 'gain' ? 1.9 : 1.8;
  const proteinG = Math.round(proteinPerKg * weightKg);
  const proteinKcal = proteinG * 4;

  const fatKcal = goalCalories * 0.25;
  const fatG = Math.round(fatKcal / 9);

  const remainingKcal = Math.max(goalCalories - proteinKcal - fatKcal, 0);
  const carbsG = Math.round(remainingKcal / 4);

  return { protein: proteinG, fat: fatG, carbs: carbsG };
}

export function calcWaterMl(weightKg) {
  const raw = weightKg * 35;
  return Math.round(raw / 50) * 50;
}

export function runCalculator(input) {
  const bmr = calcBMR(input);
  const tdee = calcTDEE(bmr, input.activityLevel);
  const goalCalories = calcGoalCalories(tdee, input.goalType, input.goalIntensity);
  const macros = calcMacros(goalCalories, input.goalType, input.weightKg);
  const waterMl = calcWaterMl(input.weightKg);
  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    goalCalories: Math.round(goalCalories),
    macros,
    waterMl,
  };
}
