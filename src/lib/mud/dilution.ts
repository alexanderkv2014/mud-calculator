import { CalcError, fmt, type CalcResult, type Metric } from "./format";

const m = (name: string, value: string, unit?: string): Metric =>
  unit === undefined ? { name, value } : { name, value, unit };

/**
 * Разбавление раствора жидкостью без твёрдой фазы (вода для РВО, базовое масло для РУО).
 * mode "density": снизить плотность до целевой; mode "lgs": снизить содержание LGS до целевого.
 */
export function calcDilution(i: {
  mode: "density" | "lgs";
  V: number;
  /** Плотность раствора, г/см³ */
  rho: number;
  /** Текущее содержание LGS, % об. (для режима lgs) */
  lgs?: number;
  /** Целевая плотность (г/см³) или целевой LGS (% об.) */
  target: number;
  /** Плотность разбавителя, г/см³ (вода = 1,0) */
  rhoDiluent?: number;
}): CalcResult {
  const { mode, V, rho, target, rhoDiluent = 1, lgs = 0 } = i;
  if (V <= 0 || rho <= 0 || rhoDiluent <= 0 || target <= 0)
    throw new CalcError("Объём, плотности и цель должны быть больше 0");

  let add: number;
  if (mode === "density") {
    if (target >= rho) throw new CalcError("Целевая плотность должна быть ниже текущей");
    if (target <= rhoDiluent)
      throw new CalcError("Целевая плотность должна быть выше плотности разбавителя");
    add = (V * (rho - target)) / (target - rhoDiluent);
  } else {
    if (lgs <= 0) throw new CalcError("Укажите текущее содержание LGS");
    if (target >= lgs) throw new CalcError("Целевой LGS должен быть ниже текущего");
    add = V * (lgs / target - 1);
  }

  const finalVol = V + add;
  const finalRho = (V * rho + add * rhoDiluent) / finalVol;
  const finalLgs = mode === "lgs" ? (lgs * V) / finalVol : undefined;
  // Чтобы объём системы не рос: слить часть раствора, затем долить разбавитель до исходного объёма
  const dump = (add * V) / finalVol;
  const warnings: string[] = [];
  if (mode === "lgs" && finalRho < rho * 0.97)
    warnings.push("Плотность заметно упадёт — потребуется доутяжеление.");

  return {
    metrics: [
      m("Добавить разбавителя", fmt(add, 2), "м³"),
      m("Объём после разбавления", fmt(finalVol, 2), "м³"),
      m("Плотность после", fmt(finalRho, 3), "г/см³"),
      ...(finalLgs === undefined ? [] : [m("LGS после", fmt(finalLgs, 2), "%")]),
      m("Слить перед разбавлением (объём без роста)", fmt(dump, 2), "м³"),
    ],
    warnings,
    report: `РАСЧЁТ: РАЗБАВЛЕНИЕ

Входные данные: V = ${fmt(V, 2)} м³, ρ = ${fmt(rho, 3)} г/см³, ρ разбавителя = ${fmt(rhoDiluent, 3)} г/см³

${
  mode === "density"
    ? `Цель: плотность ${fmt(target, 3)} г/см³
Vдоб = V·(ρ − ρц) / (ρц − ρразб) = ${fmt(add, 3)} м³`
    : `Цель: LGS ${fmt(target, 2)} % (сейчас ${fmt(lgs, 2)} %)
Vдоб = V·(LGS / LGSц − 1) = ${fmt(add, 3)} м³`
}

Итоговый объём ${fmt(finalVol, 3)} м³, плотность ${fmt(finalRho, 4)} г/см³
Без роста объёма: слить ${fmt(dump, 3)} м³ раствора и долить столько же разбавителя.

Допущение: объёмы аддитивны, разбавитель не содержит твёрдой фазы.`,
  };
}
