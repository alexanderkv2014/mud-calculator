import { CalcError, fmt, type CalcResult, type Metric } from "./format";

const m = (name: string, value: string, unit?: string): Metric =>
  unit === undefined ? { name, value } : { name, value, unit };

const RHO_LGS = 2.6;
const RHO_HGS = 4.2;
/** Бентонит-эквивалент: 5 фунт/барр на 1 мл метиленового синего на 1 мл раствора ≈ 14,27 кг/м³. */
const BENTONITE_KG_PER_MBT = 14.27;

/** Коэффициент увеличения объёма воды из-за растворённых хлоридов (Cl⁻ в мг/л). */
export const brineVolumeFactor = (cl: number) => 1 + 5.88e-8 * cl ** 1.2;
/** Плотность хлоридной воды, г/см³ (Cl⁻ в мг/л). */
export const brineDensity = (cl: number) => 1 + 1.94e-6 * cl ** 0.95;

/** Анализ твёрдой фазы раствора на водной основе (РВО / WBM) по данным реторты. */
export function calcWbmSolids(i: {
  mw: number;
  oil: number;
  water: number;
  cl: number;
  oilSg?: number;
  mbt?: number;
}): CalcResult {
  const { mw, oil, water, cl, oilSg = 0.85, mbt = 0 } = i;
  if (mw <= 0 || oilSg <= 0 || water <= 0 || oil < 0 || oil + water >= 100 || cl < 0 || mbt < 0)
    throw new CalcError("Проверьте входные данные");

  const vsw = water * brineVolumeFactor(cl);
  const rhoSw = brineDensity(cl);
  const vss = 100 - oil - vsw;
  if (vss <= 0) throw new CalcError("Взвешенные твёрдые ≤ 0: проверьте реторту и хлориды");

  const asg = (100 * mw - vsw * rhoSw - oil * oilSg) / vss;
  const lgsRaw = ((RHO_HGS - asg) / (RHO_HGS - RHO_LGS)) * vss;
  const hgsRaw = vss - lgsRaw;
  const warnings: string[] = [];
  if (lgsRaw < 0 || hgsRaw < 0)
    warnings.push("ASG вне диапазона 2.6–4.2, LGS/HGS ограничены нулём.");
  const lgs = Math.max(0, lgsRaw);
  const hgs = Math.max(0, hgsRaw);

  const bentKg = mbt * BENTONITE_KG_PER_MBT;
  const bentVol = bentKg / 26;
  if (bentVol > lgs) warnings.push("Бентонит по МБТ больше LGS: проверьте МБТ и реторту.");
  const drilled = Math.max(0, lgs - bentVol);

  const back = {
    vol: oil + vsw + lgs + hgs,
    mw: (oil * oilSg + vsw * rhoSw + lgs * RHO_LGS + hgs * RHO_HGS) / 100,
    water: vsw / brineVolumeFactor(cl),
  };
  const tol = 1e-6;
  const converged =
    Math.abs(back.vol - 100) < tol &&
    Math.abs(back.mw - mw) < tol &&
    Math.abs(back.water - water) < tol;
  if (!converged)
    warnings.push("Обратный расчёт не сошёлся: введённые данные не дают согласованного состава.");

  return {
    metrics: [
      m("Вода с поправкой на соль", fmt(vsw, 2), "%"),
      m("Плотность воды", fmt(rhoSw, 3), "г/см³"),
      m("Взвешенные твёрдые", fmt(vss, 2), "%"),
      m("ASG", fmt(asg, 3)),
      m("LGS", fmt(lgs, 2), "%"),
      m("HGS", fmt(hgs, 2), "%"),
      m("LGS", fmt(lgs * 26, 1), "кг/м³"),
      m("HGS", fmt(hgs * 42, 1), "кг/м³"),
      m("Бентонит", fmt(bentKg, 1), "кг/м³"),
      m("Выбуренная порода", fmt(drilled, 2), "%"),
      m("Обратный расчёт", converged ? "сошёлся" : "НЕ сошёлся"),
    ],
    warnings,
    report: `РАСЧЁТ: ТВЁРДАЯ ФАЗА РВО (API RP 13B-1)

Входные данные: MW = ${fmt(mw, 3)} г/см³, масло ${fmt(oil, 2)} %, вода ${fmt(water, 2)} %, Cl⁻ = ${fmt(cl, 1)} мг/л, МБТ = ${fmt(mbt, 2)}

1. Вода с поправкой: ${fmt(water, 2)} × (1 + 5,88·10⁻⁸ · Cl^1,2) = ${fmt(vsw, 4)} %
2. Плотность воды: 1 + 1,94·10⁻⁶ · Cl^0,95 = ${fmt(rhoSw, 4)} г/см³
3. Взвешенные твёрдые = 100 − ${fmt(oil, 2)} − ${fmt(vsw, 4)} = ${fmt(vss, 4)} %
4. ASG = (100·MW − Vв·ρв − Vм·ρм) / Vтв = ${fmt(asg, 4)}
5. LGS = (${RHO_HGS} − ASG) / (${RHO_HGS} − ${RHO_LGS}) × Vтв = ${fmt(lgs, 4)} % (${fmt(lgs * 26, 1)} кг/м³)
   HGS = Vтв − LGS = ${fmt(hgs, 4)} % (${fmt(hgs * 42, 1)} кг/м³)
6. Бентонит = МБТ × ${BENTONITE_KG_PER_MBT} = ${fmt(bentKg, 1)} кг/м³ (${fmt(bentVol, 3)} %); выбуренная порода = LGS − бентонит = ${fmt(drilled, 3)} %

ОБРАТНЫЙ РАСЧЁТ: сумма фаз ${fmt(back.vol, 6)} %, плотность ${fmt(back.mw, 6)} г/см³ (ввод ${fmt(mw, 6)}), вода ${fmt(back.water, 6)} % (ввод ${fmt(water, 6)}) — ${converged ? "СОШЁЛСЯ" : "НЕ СОШЁЛСЯ"}

Примечание: формулы поправки на соль даны для хлоридной (NaCl-эквивалентной) воды.`,
  };
}
