import { CalcError, fmt, parseRatio, type CalcResult, type Metric } from "./format";

const m = (name: string, value: string, unit?: string): Metric =>
  unit === undefined ? { name, value } : { name, value, unit };

const RHO_BARITE = 4200;
const RHO_CHALK = 2700;

/** Масса утяжелителя с учётом его объёма: 0, если утяжелять не нужно; null, если плотность недостижима. */
function weighting(mass: number, volume: number, target: number, rhoMat: number): number | null {
  const need = 1000 * target * volume - mass;
  if (need <= 0) return 0;
  const k = 1 - (1000 * target) / rhoMat;
  return k > 0 ? need / k : null;
}

const show = (x: number | null, d = 1) => (x === null ? "недостижимо" : fmt(x, d));

/* ---------- Желаемое ВНО и корректировка РУО ---------- */

export function calcOwr(i: {
  V: number;
  rhoFact: number;
  water: number;
  oil: number;
  oilSg: number;
  rhoTarget: number;
  target: string;
  /** Плотность добавляемой водной фазы, г/см³ (рассол тяжелее воды). По умолчанию 1. */
  waterSg?: number;
}): CalcResult {
  const { V, rhoFact, water, oil, oilSg, rhoTarget, waterSg = 1 } = i;
  if (V <= 0) throw new CalcError("Объём должен быть больше 0");
  if (rhoFact <= 0 || rhoTarget <= 0 || oilSg <= 0 || waterSg <= 0)
    throw new CalcError("Плотности должны быть больше 0");
  if (water < 0 || oil < 0 || water + oil <= 0 || water + oil > 100)
    throw new CalcError("Проверьте масло и воду по реторте");
  const [targetOil, targetWater] = parseRatio(i.target);
  if (targetOil <= 0 || targetOil >= 1)
    throw new CalcError("ВНО должно быть реальным, например 70/30");

  const Vw = (V * water) / 100;
  const Vo = (V * oil) / 100;
  const oilAdd = Math.max(0, (targetOil / targetWater) * Vw - Vo);
  const waterAdd = Math.max(0, (targetWater / targetOil) * Vo - Vw);
  const baseAfter = V + oilAdd + waterAdd;
  const massAfter = 1000 * rhoFact * V + 1000 * oilSg * oilAdd + 1000 * waterSg * waterAdd;
  const barite = weighting(massAfter, baseAfter, rhoTarget, RHO_BARITE);
  const chalk = weighting(massAfter, baseAfter, rhoTarget, RHO_CHALK);
  const finalVol = barite === null ? null : baseAfter + barite / RHO_BARITE;
  const factOil = (oil / (oil + water)) * 100;

  const warnings: string[] = [];
  if (barite === 0)
    warnings.push(
      "После жидкостной корректировки плотность уже не ниже целевой — утяжелитель не нужен.",
    );
  if (barite === null)
    warnings.push("Целевая плотность выше плотности барита — расчёт невозможен.");
  else if (chalk === null)
    warnings.push("Целевая плотность выше плотности мела — утяжеление мелом невозможно.");
  warnings.push("Барит и мел — альтернативы: складывать их нельзя.");

  return {
    metrics: [
      m("Факт. ВНО", `${fmt(factOil, 1)}/${fmt(100 - factOil, 1)}`),
      m("Масло добавить", fmt(oilAdd, 3), "м³"),
      m("Водную фазу добавить", fmt(waterAdd, 3), "м³"),
      m("Объём после коррекции", fmt(baseAfter, 3), "м³"),
      m("Барит (или)", show(barite), "кг"),
      m("Мел (или)", show(chalk), "кг"),
      m("Итоговый объём с баритом", finalVol === null ? "—" : fmt(finalVol, 3), "м³"),
    ],
    warnings,
    report: `РАСЧЁТ: ЖЕЛАЕМОЕ ВНО И КОРРЕКТИРОВКА РУО

Входные данные: V = ${fmt(V, 3)} м³, ρ факт = ${fmt(rhoFact, 3)}, ρ цель = ${fmt(rhoTarget, 3)} г/см³,
масло ${fmt(oil, 2)} %, вода ${fmt(water, 2)} %, ρ масла = ${fmt(oilSg, 3)}, ρ водной фазы = ${fmt(waterSg, 3)} г/см³, ВНО цель ${i.target}

1. Объёмы фаз: масло ${fmt(Vo, 4)} м³, вода ${fmt(Vw, 4)} м³
2. Добавить: масло ${fmt(oilAdd, 4)} м³, водная фаза ${fmt(waterAdd, 4)} м³ → объём ${fmt(baseAfter, 4)} м³
3. Масса после коррекции: 1000·${fmt(rhoFact, 3)}·${fmt(V, 3)} + 1000·${fmt(oilSg, 3)}·${fmt(oilAdd, 4)} + 1000·${fmt(waterSg, 3)}·${fmt(waterAdd, 4)} = ${fmt(massAfter, 2)} кг
4. Утяжелитель: m = (1000·ρцель·Vпосле − M) / (1 − 1000·ρцель/ρреагента)
   барит ${show(barite, 2)} кг, мел ${show(chalk, 2)} кг (барит ИЛИ мел)`,
  };
}

/* ---------- Смешивание растворов ---------- */

export function calcMix(i: {
  v1: number;
  rho1: number;
  owr1: string;
  v2: number;
  rho2: number;
  owr2: string;
  /** Твёрдая фаза по реторте, % — нужна для точного ВНО. По умолчанию 0. */
  solids1?: number;
  solids2?: number;
}): CalcResult {
  const { v1, rho1, v2, rho2, solids1 = 0, solids2 = 0 } = i;
  if (v1 < 0 || v2 < 0 || v1 + v2 <= 0) throw new CalcError("Проверьте объёмы");
  if (rho1 <= 0 || rho2 <= 0) throw new CalcError("Плотности должны быть больше 0");
  if (solids1 < 0 || solids1 >= 100 || solids2 < 0 || solids2 >= 100)
    throw new CalcError("Твёрдая фаза должна быть от 0 до 100 %");
  const [ok1, wk1] = parseRatio(i.owr1);
  const [ok2, wk2] = parseRatio(i.owr2);

  const finalVol = v1 + v2;
  const finalRho = (rho1 * v1 + rho2 * v2) / finalVol;
  const liq1 = v1 * (1 - solids1 / 100);
  const liq2 = v2 * (1 - solids2 / 100);
  const oilT = liq1 * ok1 + liq2 * ok2;
  const waterT = liq1 * wk1 + liq2 * wk2;
  const oilRatio = (oilT / (oilT + waterT)) * 100;
  const finalSolids = (v1 * solids1 + v2 * solids2) / finalVol;

  return {
    metrics: [
      m("Итоговый объём", fmt(finalVol, 3), "м³"),
      m("Итоговая плотность", fmt(finalRho, 3), "г/см³"),
      m("Итоговое ВНО", `${fmt(oilRatio, 1)}/${fmt(100 - oilRatio, 1)}`),
      m("Твёрдая фаза", fmt(finalSolids, 2), "%"),
    ],
    warnings:
      solids1 === 0 && solids2 === 0
        ? ["Твёрдая фаза не указана: ВНО считается как при одинаковом содержании твёрдой фазы."]
        : [],
    report: `РАСЧЁТ: СМЕШИВАНИЕ РАСТВОРОВ

Раствор 1: ${fmt(v1, 3)} м³, ${fmt(rho1, 3)} г/см³, ВНО ${i.owr1}, твёрдая фаза ${fmt(solids1, 2)} %
Раствор 2: ${fmt(v2, 3)} м³, ${fmt(rho2, 3)} г/см³, ВНО ${i.owr2}, твёрдая фаза ${fmt(solids2, 2)} %

1. Объём: ${fmt(v1, 3)} + ${fmt(v2, 3)} = ${fmt(finalVol, 4)} м³
2. Плотность: (${fmt(rho1, 3)}·${fmt(v1, 3)} + ${fmt(rho2, 3)}·${fmt(v2, 3)}) / ${fmt(finalVol, 3)} = ${fmt(finalRho, 4)} г/см³
3. Жидкая фаза: V·(1 − твёрдая/100) → ${fmt(liq1, 4)} и ${fmt(liq2, 4)} м³
4. Масло ${fmt(oilT, 4)} м³, вода ${fmt(waterT, 4)} м³ → ВНО ${fmt(oilRatio, 2)}/${fmt(100 - oilRatio, 2)}

Допущение: объёмы и массы аддитивны, усадка не учитывается.`,
  };
}
