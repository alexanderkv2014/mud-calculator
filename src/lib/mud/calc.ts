import { CalcError, fmt, type CalcResult, type Metric } from "./format";

export const MATERIALS: Record<string, number> = {
  "Барит - 4.20 г/см³": 4200,
  "Мел - 2.70 г/см³": 2700,
  "Калий хлор - 1.984 г/см³": 1984,
  "Натрий хлор / Галит - 2.16 г/см³": 2160,
  "Кальций хлор - 2.15 г/см³": 2150,
  "Бентонит - 2.60 г/см³": 2600,
  "Гематит - 5.20 г/см³": 5200,
};

export const MAX_DELTA: Record<string, number | null> = {
  "Калий хлор - 1.984 г/см³": 0.16,
  "Натрий хлор / Галит - 2.16 г/см³": 0.2,
  "Кальций хлор - 2.15 г/см³": 0.4,
  "Мел - 2.70 г/см³": 0.35,
  "Бентонит - 2.60 г/см³": 0.0,
  "Барит - 4.20 г/см³": null,
  "Гематит - 5.20 г/см³": null,
};

export const MAX_CONC: Record<string, number | null> = {
  "Калий хлор - 1.984 г/см³": 310,
  "Натрий хлор / Галит - 2.16 г/см³": 320,
  "Кальций хлор - 2.15 г/см³": 670,
  "Мел - 2.70 г/см³": 900,
  "Бентонит - 2.60 г/см³": 60,
  "Барит - 4.20 г/см³": null,
  "Гематит - 5.20 г/см³": null,
};

export const CURRENT_CONC_IDS: { key: string; label: string; material: string }[] = [
  { key: "barite", label: "Барит уже в растворе, кг/м³", material: "Барит - 4.20 г/см³" },
  { key: "chalk", label: "Мел уже в растворе, кг/м³", material: "Мел - 2.70 г/см³" },
  { key: "kcl", label: "KCl уже в растворе, кг/м³", material: "Калий хлор - 1.984 г/см³" },
  {
    key: "nacl",
    label: "NaCl/галит уже в растворе, кг/м³",
    material: "Натрий хлор / Галит - 2.16 г/см³",
  },
  { key: "cacl2", label: "CaCl2 уже в растворе, кг/м³", material: "Кальций хлор - 2.15 г/см³" },
  { key: "bentonite", label: "Бентонит уже в растворе, кг/м³", material: "Бентонит - 2.60 г/см³" },
];

const m = (name: string, value: string, unit?: string): Metric =>
  unit === undefined ? { name, value } : { name, value, unit };

/* ---------- 2. Утяжеление ---------- */

export function calcWeight(i: {
  V: number;
  rhoFact: number;
  rhoTarget: number;
  material: string;
  current: number;
}): CalcResult {
  const { V, rhoFact, rhoTarget, material, current } = i;
  if (V <= 0) throw new CalcError("Объём должен быть больше 0");
  if (rhoTarget <= rhoFact) throw new CalcError("Это не утяжеление");
  const rhoMat = MATERIALS[material];
  if (!rhoMat) throw new CalcError("Выбери реагент");
  if (1000 * rhoTarget >= rhoMat) throw new CalcError("Целевая плотность выше плотности реагента");
  if (current < 0) throw new CalcError("Текущая концентрация не может быть отрицательной");

  const addKg = (1000 * V * (rhoTarget - rhoFact)) / (1 - (1000 * rhoTarget) / rhoMat);
  const addVol = addKg / rhoMat;
  const finalVol = V + addVol;
  const addKgM3 = addKg / V;
  const finalConc = current + addKgM3;
  const maxDelta = MAX_DELTA[material] ?? null;
  const maxConc = MAX_CONC[material] ?? null;
  const requestedDelta = rhoTarget - rhoFact;

  let availableDelta: number | null = null;
  let availableConc: number | null = null;
  const warnings: string[] = [];
  if (material.includes("хлор"))
    warnings.push(
      "Соль растворяется в воде, а расчёт принимает её сухой объём: результат приближённый. Для точного подбора рассола используйте «Приготовление».",
    );
  if (maxDelta !== null && maxConc !== null) {
    const usedPart = Math.max(0, Math.min(1, current / maxConc));
    availableDelta = maxDelta * (1 - usedPart);
    availableConc = Math.max(0, maxConc - current);
    if (requestedDelta > availableDelta + 1e-9)
      warnings.push(
        `Рекомендуемый предел подъёма этим реагентом ≈ +${fmt(availableDelta, 2)} г/см³, запрошено +${fmt(requestedDelta, 2)}. Расчёт показан, но практически это за пределом.`,
      );
    if (addKgM3 > availableConc + 1e-9)
      warnings.push(
        `Требуется ${fmt(addKgM3, 1)} кг/м³, рекомендуемый запас ${fmt(availableConc, 1)} кг/м³.`,
      );
  } else {
    warnings.push("Жёсткого лимита нет. Контролируйте реологию, HGS, седиментацию и ЭЦП.");
  }

  const checkRho = (1000 * V * rhoFact + addKg) / finalVol / 1000;

  return {
    metrics: [
      m("Добавить", fmt(addKg, 1), "кг"),
      m("Добавить", fmt(addKgM3, 1), "кг/м³"),
      m("Объём добавки", fmt(addVol, 3), "м³"),
      m("Итоговый объём", fmt(finalVol, 3), "м³"),
      m("Конц. после", fmt(finalConc, 1), "кг/м³"),
      m(
        "Запас подъёма",
        availableDelta === null ? "без лимита" : `+${fmt(availableDelta, 2)}`,
        availableDelta === null ? undefined : "г/см³",
      ),
    ],
    warnings,
    report: `ПОДРОБНЫЙ РАСЧЁТ: УТЯЖЕЛЕНИЕ

Входные данные:
- Объём V = ${fmt(V, 3)} м³
- Текущая плотность ρфакт = ${fmt(rhoFact, 3)} г/см³
- Целевая плотность ρцель = ${fmt(rhoTarget, 3)} г/см³
- Реагент = ${material} (ρ = ${rhoMat} кг/м³)
- Текущая концентрация реагента = ${fmt(current, 3)} кг/м³

ШАГ 1. Проверка
Δρ = ${fmt(rhoTarget, 3)} - ${fmt(rhoFact, 3)} = ${fmt(requestedDelta, 6)} г/см³

ШАГ 2. Масса исходного раствора
Mисх = 1000 × V × ρфакт = ${fmt(1000 * V * rhoFact, 3)} кг

ШАГ 3. Простой (неверный) недобор массы
1000 × V × Δρ = ${fmt(1000 * V * requestedDelta, 3)} кг
Так считать нельзя: утяжелитель сам занимает объём.

ШАГ 4. Формула с объёмной поправкой
m = 1000 × V × (ρцель - ρфакт) / (1 - 1000 × ρцель / ρреагента)
m = 1000 × ${fmt(V, 3)} × ${fmt(requestedDelta, 6)} / (1 - 1000 × ${fmt(rhoTarget, 3)} / ${rhoMat})
m = ${fmt(addKg, 6)} кг

ШАГ 5. Объём добавки и итоговый объём
Vдобавки = ${fmt(addKg, 6)} / ${rhoMat} = ${fmt(addVol, 6)} м³
Vитог = ${fmt(V, 3)} + ${fmt(addVol, 6)} = ${fmt(finalVol, 6)} м³

ШАГ 6. Проверка плотности
ρпроверка = (${fmt(1000 * V * rhoFact, 3)} + ${fmt(addKg, 3)}) / ${fmt(finalVol, 6)} / 1000 = ${fmt(checkRho, 6)} г/см³

ШАГ 7. Дозировка и концентрация
кг/м³ = ${fmt(addKg, 6)} / ${fmt(V, 3)} = ${fmt(addKgM3, 6)} кг/м³
Концентрация после = ${fmt(current, 3)} + ${fmt(addKgM3, 6)} = ${fmt(finalConc, 6)} кг/м³

ШАГ 8. Ограничения по реагенту
${
  availableDelta === null
    ? "Для этого реагента жёсткий лимит не задан. Контролируйте реологию, HGS и ЭЦП."
    : `Максимальная условная концентрация = ${fmt(maxConc ?? 0, 3)} кг/м³
Оставшийся запас концентрации = ${fmt(availableConc ?? 0, 6)} кг/м³
Доступный подъем плотности = +${fmt(availableDelta, 6)} г/см³
Запрошенный подъем плотности = +${fmt(requestedDelta, 6)} г/см³`
}

ИТОГ:
- Добавить всего: ${fmt(addKg, 1)} кг
- Добавить на 1 м³: ${fmt(addKgM3, 1)} кг/м³
- Итоговый объём: ${fmt(finalVol, 3)} м³
- Концентрация после: ${fmt(finalConc, 1)} кг/м³`,
  };
}

/* ---------- 4. LGS/HGS РУО ---------- */

export type BrineSalt = "CaCl2" | "NaCl" | "KCl";

const SALT_META: Record<BrineSalt, { label: string; clFactor: number }> = {
  CaCl2: { label: "CaCl₂", clFactor: 110.98 / 70.9 },
  NaCl: { label: "NaCl", clFactor: 58.44 / 35.45 },
  KCl: { label: "KCl", clFactor: 74.55 / 35.45 },
};

export function brineSgFromPct(salt: BrineSalt, pct: number): number {
  if (salt === "CaCl2") return 0.99707 + 0.007923 * pct + 0.00004964 * pct ** 2;
  if (salt === "NaCl") return 0.99707 + 0.006504 * pct + 0.00004395 * pct ** 2;
  return 0.99707 + 0.005 * pct + 0.0000355 * pct ** 2;
}

const RHO_LGS = 2.6;
const RHO_HGS = 4.2;
const RHO_CACO3 = 2.7;

export function calcRuo(i: {
  mw: number;
  oil: number;
  oilSg: number;
  water: number;
  cl: number;
  salt: BrineSalt;
  caco3?: number;
}): CalcResult {
  const { mw, oil, oilSg, water, cl, salt, caco3 = 0 } = i;
  if (mw <= 0 || oilSg <= 0 || water <= 0 || oil < 0 || oil + water >= 100 || cl < 0 || caco3 < 0)
    throw new CalcError("Проверьте входные данные");
  const meta = SALT_META[salt];

  const saltMgL = meta.clFactor * cl;
  const saltPct = (100 * saltMgL) / (saltMgL + 10000 * water);
  const wps = saltPct * 10000;
  const brineSg = brineSgFromPct(salt, saltPct);
  const brinePct = water / (brineSg * (1 - wps * 0.000001));
  const insoluble = 100 - oil - brinePct;

  const vCaco3 = (caco3 / (RHO_CACO3 * 1000)) * 100;
  const solids = insoluble - vCaco3;
  if (solids <= 0)
    throw new CalcError("Твёрдая фаза без CaCO₃ ≤ 0. Проверьте реторту, хлориды и CaCO₃.");
  const solidsMass = mw * 100 - oil * oilSg - brinePct * brineSg - vCaco3 * RHO_CACO3;
  const asg = solidsMass / solids;
  const lgsRaw = ((RHO_HGS - asg) / (RHO_HGS - RHO_LGS)) * solids;
  const hgsRaw = solids - lgsRaw;

  const warnings: string[] = [];
  if (lgsRaw < 0 || hgsRaw < 0)
    warnings.push("ASG вне диапазона 2.6–4.2, LGS/HGS ограничены нулём.");
  const lgs = Math.max(0, lgsRaw);
  const hgs = Math.max(0, hgsRaw);

  // Обратный расчёт: из результата восстанавливаем исходный раствор
  const back = {
    vol: oil + brinePct + vCaco3 + lgs + hgs,
    mw:
      (oil * oilSg + brinePct * brineSg + vCaco3 * RHO_CACO3 + lgs * RHO_LGS + hgs * RHO_HGS) / 100,
    water: brinePct * brineSg * (1 - wps * 0.000001),
    cl: (wps * 0.000001 * brinePct * brineSg * 10000) / meta.clFactor,
    caco3: vCaco3 * RHO_CACO3 * 10,
  };
  const tol = 1e-6;
  const converged =
    Math.abs(back.vol - 100) < tol &&
    Math.abs(back.mw - mw) < tol &&
    Math.abs(back.water - water) < tol &&
    Math.abs(back.cl - cl) < tol * Math.max(1, cl) &&
    Math.abs(back.caco3 - caco3) < tol * Math.max(1, caco3);
  if (!converged)
    warnings.push("Обратный расчёт не сошёлся: введённые данные не дают согласованного состава.");

  const owrOil = (oil / (oil + water)) * 100;

  return {
    metrics: [
      m("ВНО", `${fmt(owrOil, 1)}/${fmt(100 - owrOil, 1)}`),
      m("WPS", fmt(wps, 1), "ppm"),
      m("Плотность рассола", fmt(brineSg, 3), "г/см³"),
      m("Рассол", fmt(brinePct, 2), "%"),
      m("Нерастворимые твёрдые", fmt(insoluble, 2), "%"),
      m("CaCO₃", fmt(vCaco3, 2), "%"),
      m("ASG (без CaCO₃)", fmt(asg, 3)),
      m("LGS", fmt(lgs, 2), "%"),
      m("HGS", fmt(hgs, 2), "%"),
      m("LGS", fmt(lgs * 26, 1), "кг/м³"),
      m("HGS", fmt(hgs * 42, 1), "кг/м³"),
      m("Обратный расчёт", converged ? "сошёлся" : "НЕ сошёлся"),
    ],
    warnings,
    report: `РАСЧЁТ: LGS/HGS РУО (API RP 13B-2, CaCO₃ отдельно)

Входные данные: MW = ${fmt(mw, 3)} г/см³, масло ${fmt(oil, 2)} %, вода ${fmt(water, 2)} %, ρ масла ${fmt(oilSg, 3)} г/см³,
Cl⁻ = ${fmt(cl, 1)} мг/л (${meta.label}), CaCO₃ = ${fmt(caco3, 1)} кг/м³

1. Соль: ${fmt(saltMgL, 1)} мг/л → ${fmt(saltPct, 4)} % масс. в водной фазе, WPS = ${fmt(wps, 1)} ppm
2. Рассол: ρ = ${fmt(brineSg, 4)} г/см³, скорректированный объём = ${fmt(brinePct, 4)} %
3. Нерастворимые твёрдые = 100 − ${fmt(oil, 2)} − ${fmt(brinePct, 4)} = ${fmt(insoluble, 4)} %
4. CaCO₃ = ${fmt(caco3, 1)} / ${RHO_CACO3 * 1000} × 100 = ${fmt(vCaco3, 4)} %; остальные твёрдые = ${fmt(solids, 4)} %
5. ASG = ${fmt(solidsMass, 4)} г / ${fmt(solids, 4)} см³ = ${fmt(asg, 4)}
6. LGS = (${RHO_HGS} − ASG) / (${RHO_HGS} − ${RHO_LGS}) × твёрдые = ${fmt(lgs, 4)} % (${fmt(lgs * 26, 1)} кг/м³)
   HGS = твёрдые − LGS = ${fmt(hgs, 4)} % (${fmt(hgs * 42, 1)} кг/м³)

ОБРАТНЫЙ РАСЧЁТ
Сумма фаз: ${fmt(back.vol, 6)} % (норма 100)
Плотность: ${fmt(back.mw, 6)} г/см³ (ввод ${fmt(mw, 6)})
Вода: ${fmt(back.water, 6)} % (ввод ${fmt(water, 6)})
Cl⁻: ${fmt(back.cl, 3)} мг/л (ввод ${fmt(cl, 3)})
CaCO₃: ${fmt(back.caco3, 6)} кг/м³ (ввод ${fmt(caco3, 6)})
Результат: ${converged ? "СОШЁЛСЯ" : "НЕ СОШЁЛСЯ"}

Примечание: растворимые соли входят в сухой остаток реторты, но не относятся к LGS/HGS.`,
  };
}

/* ---------- 5. Выбуренная порода ---------- */

export function calcCuttings(i: {
  rho: number;
  k: number;
  cl: number;
  ca: number;
  caco3: number;
  barite: number;
  grease: number;
  solid: number;
}): CalcResult {
  const { rho, k, cl, ca, caco3, barite, grease, solid } = i;
  const water = 100 - grease - solid;
  if (rho <= 0) throw new CalcError("Плотность должна быть больше 0");
  if (water < 0 || solid < 0) throw new CalcError("Проверь реторту: смазка + твёрдая фаза > 100 %");

  const vSolid = solid / 100;
  const vBarite = barite / 4200;
  const vCaco3 = caco3 / 2700;
  const kclMgL = k * (74.55 / 39.1);
  const clFromKcl = kclMgL * (35.45 / 74.55);
  const cacl2MgL = ca * (110.98 / 40.08);
  const clFromCacl2 = cacl2MgL * (70.9 / 110.98);
  const clRemaining = Math.max(0, cl - clFromKcl - clFromCacl2);
  const naclMgL = clRemaining * (58.44 / 35.45);
  const kclKg = kclMgL / 1000;
  const cacl2Kg = cacl2MgL / 1000;
  const naclKg = naclMgL / 1000;
  const vKcl = kclKg / 1980;
  const vCacl2 = cacl2Kg / 2150;
  const vNacl = naclKg / 2160;
  const known = vBarite + vCaco3 + vKcl + vCacl2 + vNacl;
  const vCut = Math.max(0, vSolid - known);
  const cutPct = vCut * 100;

  const warnings: string[] = [];
  if (cl > 0 && cl < clFromKcl + clFromCacl2)
    warnings.push("Хлоридов меньше, чем дают K⁺ и Ca²⁺ — NaCl принят равным нулю, проверь анализ.");
  if (vSolid < known)
    warnings.push("Известные solids превышают твердую фазу по реторте — проверь дозировки.");
  if (cutPct > 6) warnings.push("Выбуренная порода выше 6 % — усиль очистку.");

  return {
    metrics: [
      m("Вода по реторте", fmt(water, 1), "%"),
      m("Выбуренная порода", fmt(cutPct, 2), "%"),
      m("Известные solids", fmt(known * 100, 2), "%"),
    ],
    warnings,
    report: `ПОДРОБНЫЙ РАСЧЁТ: ВЫБУРЕННАЯ ПОРОДА

Входные данные:
- ρ раствора = ${fmt(rho, 3)} г/см³
- K⁺ = ${fmt(k, 1)} мг/л, Cl⁻ = ${fmt(cl, 1)} мг/л, Ca²⁺ = ${fmt(ca, 1)} мг/л
- CaCO₃ = ${fmt(caco3, 1)} кг/м³, Барит = ${fmt(barite, 1)} кг/м³
- Смазка = ${fmt(grease, 2)} %, Твёрдая фаза = ${fmt(solid, 2)} %

ШАГ 1. Вода по реторте
Water = 100 - Смазка - Твёрдая фаза = ${fmt(water, 3)} %

ШАГ 2. Объёмные доли известных твёрдых (на 1 м³)
Vsolid = ${fmt(vSolid, 6)} м³
Vбарит = ${fmt(barite, 1)} / 4200 = ${fmt(vBarite, 8)} м³
VCaCO₃ = ${fmt(caco3, 1)} / 2700 = ${fmt(vCaco3, 8)} м³

ШАГ 3. Соли из ионного анализа
KCl = K⁺ × 74.55 / 39.10 = ${fmt(kclMgL, 1)} мг/л → ${fmt(kclKg, 4)} кг/м³ → V = ${fmt(vKcl, 8)} м³
Cl⁻ от KCl = ${fmt(clFromKcl, 1)} мг/л
CaCl₂ = Ca²⁺ × 110.98 / 40.08 = ${fmt(cacl2MgL, 1)} мг/л → ${fmt(cacl2Kg, 4)} кг/м³ → V = ${fmt(vCacl2, 8)} м³
Cl⁻ от CaCl₂ = ${fmt(clFromCacl2, 1)} мг/л
Остаток Cl⁻ = max(0; ${fmt(cl, 1)} - ${fmt(clFromKcl, 1)} - ${fmt(clFromCacl2, 1)}) = ${fmt(clRemaining, 1)} мг/л
NaCl = остаток × 58.44 / 35.45 = ${fmt(naclMgL, 1)} мг/л → ${fmt(naclKg, 4)} кг/м³ → V = ${fmt(vNacl, 8)} м³

ШАГ 4. Известные solids
Known = Vбарит + VCaCO₃ + VKCl + VCaCl₂ + VNaCl = ${fmt(known, 8)} м³ = ${fmt(known * 100, 4)} %

ШАГ 5. Выбуренная порода
Vcuttings = max(0; Vsolid - Known) = ${fmt(vCut, 8)} м³
Выбуренная порода = ${fmt(cutPct, 4)} %

Примечание: соли учтены как объём сухого вещества, поэтому результат — оценка сверху для нерастворимой породы.`,
  };
}

/* ---------- 6. Приготовление ---------- */

export type ComponentKind = "empty" | "water" | "oil" | "hgs" | "lgs" | "salt";

export const COMPONENTS: Record<
  string,
  { rho: number; kind: ComponentKind; k?: number; na?: number; ca?: number; cl?: number }
> = {
  Пусто: { rho: 0, kind: "empty" },
  Вода: { rho: 1000, kind: "water" },
  "Базовое масло / дизель": { rho: 850, kind: "oil" },
  Смазка: { rho: 850, kind: "oil" },
  Барит: { rho: 4200, kind: "hgs" },
  Гематит: { rho: 5200, kind: "hgs" },
  "Карбонат кальция / CaCO3": { rho: 2700, kind: "lgs" },
  Бентонит: { rho: 2600, kind: "lgs" },
  "KCl / Калий хлор": { rho: 1984, kind: "salt", k: 39.1 / 74.55, cl: 35.45 / 74.55 },
  "NaCl / Галит": { rho: 2160, kind: "salt", na: 22.99 / 58.44, cl: 35.45 / 58.44 },
  "CaCl2 / Кальций хлор": { rho: 2150, kind: "salt", ca: 40.08 / 110.98, cl: 70.9 / 110.98 },
};

export type PrepRow = {
  id: string;
  comp: string;
  qty: string;
  unit: "кг всего" | "м³ всего";
  rho: string;
};

export function calcPrep(rows: PrepRow[]): CalcResult {
  let totalMass = 0;
  let waterMass = 0;
  let waterVol = 0;
  let oilMass = 0;
  let oilVol = 0;
  let hgsVol = 0;
  let lgsVol = 0;
  let dryVol = 0;
  let kclMass = 0;
  let naclMass = 0;
  let cacl2Mass = 0;
  let kMass = 0;
  let naMass = 0;
  let caMass = 0;
  let clMass = 0;
  const lines: string[] = [];
  const warnings: string[] = [];

  rows.forEach((r, idx) => {
    if (r.comp === "Пусто") return;
    const qty = Number(String(r.qty).replace(",", ".") || 0);
    const rho = Number(String(r.rho).replace(",", ".") || 0);
    if (!Number.isFinite(qty) || !Number.isFinite(rho) || qty < 0 || rho <= 0)
      throw new CalcError(`Строка ${idx + 1}: проверь количество и плотность`);
    const volDry = r.unit === "кг всего" ? qty / rho : qty;
    const mass = r.unit === "кг всего" ? qty : qty * rho;
    totalMass += mass;
    const info = COMPONENTS[r.comp];
    if (!info) return;
    lines.push(`${idx + 1}. ${r.comp}: ${fmt(mass, 2)} кг, объём сухого ${fmt(volDry, 4)} м³`);
    if (info.kind === "water") {
      waterMass += mass;
      waterVol += volDry;
    } else if (info.kind === "oil") {
      oilMass += mass;
      oilVol += volDry;
    } else if (info.kind === "hgs") {
      dryVol += volDry;
      hgsVol += volDry;
    } else if (info.kind === "lgs") {
      dryVol += volDry;
      lgsVol += volDry;
    } else if (info.kind === "salt") {
      if (r.comp.includes("KCl")) {
        kclMass += mass;
        kMass += mass * (info.k ?? 0);
        clMass += mass * (info.cl ?? 0);
      } else if (r.comp.includes("NaCl")) {
        naclMass += mass;
        naMass += mass * (info.na ?? 0);
        clMass += mass * (info.cl ?? 0);
      } else if (r.comp.includes("CaCl2")) {
        cacl2Mass += mass;
        caMass += mass * (info.ca ?? 0);
        clMass += mass * (info.cl ?? 0);
      }
    }
  });

  const saltMass = kclMass + naclMass + cacl2Mass;
  let brineMass = 0;
  let brineSg = 0;
  let brineVol = 0;
  if (waterMass > 0) {
    brineMass = waterMass + saltMass;
    const naclEquiv = naclMass + kclMass;
    const naclPct = (naclEquiv / brineMass) * 100;
    const cacl2Pct = (cacl2Mass / brineMass) * 100;
    brineSg =
      0.99707 +
      0.006504 * naclPct +
      0.007923 * cacl2Pct +
      0.00008334 * naclPct * cacl2Pct +
      0.00004395 * naclPct ** 2 +
      0.00004964 * cacl2Pct ** 2;
    brineVol = brineMass / (brineSg * 1000);
  } else {
    const saltDryVol = kclMass / 1984 + naclMass / 2160 + cacl2Mass / 2150;
    dryVol += saltDryVol;
    lgsVol += saltDryVol;
  }

  const totalVol = brineVol + oilVol + dryVol;
  if (totalVol <= 0) throw new CalcError("Добавь хотя бы один компонент");
  const density = totalMass / totalVol / 1000;
  const oilSg = oilVol > 0 ? oilMass / (oilVol * 1000) : 0.85;
  const totalL = totalVol * 1000;
  const kMgL = (kMass * 1e6) / totalL;
  const naMgL = (naMass * 1e6) / totalL;
  const caMgL = (caMass * 1e6) / totalL;
  const clMgL = (clMass * 1e6) / totalL;
  const wps = brineMass > 0 ? (saltMass / brineMass) * 1e6 : 0;
  const oilPct = (oilVol / totalVol) * 100;
  const waterPct = (waterVol / totalVol) * 100;
  const brinePct = (brineVol / totalVol) * 100;
  const retortSolids = 100 - oilPct - waterPct;
  const insoluble = 100 - oilPct - brinePct;
  const compHgs = (hgsVol / totalVol) * 100;
  const compLgs = (lgsVol / totalVol) * 100;
  let asg = 0;
  let lgs = 0;
  let hgs = 0;
  if (insoluble > 0) {
    asg = (density * 100 - oilPct * oilSg - brinePct * brineSg) / insoluble;
    lgs = ((4.2 - asg) / (4.2 - 2.6)) * insoluble;
    hgs = insoluble - lgs;
    if (lgs < 0 || hgs < 0) warnings.push("ASG вышел за диапазон 2.6-4.2, LGS/HGS ограничены.");
    lgs = Math.max(0, lgs);
    hgs = Math.max(0, hgs);
  }
  const owr =
    oilVol + waterVol > 0
      ? `${fmt((oilVol / (oilVol + waterVol)) * 100, 1)}/${fmt((waterVol / (oilVol + waterVol)) * 100, 1)}`
      : "0/0";
  if (saltMass > 0 && waterMass <= 0) warnings.push("Есть соль без воды — она не растворится.");
  if (retortSolids > 20) warnings.push("Твёрдая фаза выше 20 %.");
  if (cacl2Mass / Math.max(waterVol, 1e-9) > 300)
    warnings.push("CaCl₂ выше 300 кг/м³ водной фазы.");
  if (waterMass > 0 && naclMass / waterMass > 0.36)
    warnings.push(
      "NaCl выше растворимости (≈36 г на 100 г воды при 20 °C): часть соли останется твёрдой.",
    );
  if (waterMass > 0 && kclMass / waterMass > 0.34)
    warnings.push(
      "KCl выше растворимости (≈34 г на 100 г воды при 20 °C): часть соли останется твёрдой.",
    );
  if (kclMass > 0)
    warnings.push(
      "Плотность рассола с KCl считается как для NaCl-эквивалента — оценка приближённая.",
    );

  return {
    metrics: [
      m("Общая масса", fmt(totalMass, 1), "кг"),
      m("Общий объём", fmt(totalVol, 3), "м³"),
      m("Плотность", fmt(density, 3), "г/см³"),
      m("OWR", owr),
      m("Oil retort", fmt(oilPct, 2), "%"),
      m("Water retort", fmt(waterPct, 2), "%"),
      m("Retort solids", fmt(retortSolids, 2), "%"),
      m("Brine SG", fmt(brineSg, 3)),
      m("WPS", fmt(wps, 0), "ppm"),
      m("Insoluble solids", fmt(insoluble, 2), "%"),
      m("ASG", fmt(asg, 3)),
      m("LGS", fmt(lgs, 2), "%"),
      m("HGS", fmt(hgs, 2), "%"),
      m("Cl⁻", fmt(clMgL, 0), "мг/л"),
      m("Ca²⁺", fmt(caMgL, 0), "мг/л"),
    ],
    warnings,
    report: `ОТЧЕТ: ПРИГОТОВЛЕНИЕ РАСТВОРА

Компоненты:
${lines.join("\n") || "нет компонентов"}

1. Масса
Общая масса = ${fmt(totalMass, 2)} кг

2. Рассол
Масса воды = ${fmt(waterMass, 2)} кг
Масса солей = ${fmt(saltMass, 2)} кг
Масса рассола = ${fmt(brineMass, 2)} кг
Плотность рассола = ${fmt(brineSg, 4)} г/см³
Объём рассола = ${fmt(brineVol, 4)} м³

3. Объём системы
Объём масла = ${fmt(oilVol, 4)} м³
Объём нерастворимых твёрдых = ${fmt(dryVol, 4)} м³
Общий объём = ${fmt(totalVol, 4)} м³

4. Плотность
ρ = масса / объём / 1000 = ${fmt(density, 4)} г/см³

5. Реторта
Oil = ${fmt(oilPct, 2)} %
Water = ${fmt(waterPct, 2)} %
Retort solids = ${fmt(retortSolids, 2)} %

6. WPS и ионы
WPS = ${fmt(wps, 0)} ppm
K⁺ = ${fmt(kMgL, 0)} мг/л
Na⁺ = ${fmt(naMgL, 0)} мг/л
Ca²⁺ = ${fmt(caMgL, 0)} мг/л
Cl⁻ = ${fmt(clMgL, 0)} мг/л

7. LGS/HGS
Corrected brine = ${fmt(brinePct, 2)} %
Insoluble solids = ${fmt(insoluble, 2)} %
ASG = ${fmt(asg, 3)}
LGS = ${fmt(lgs, 2)} %   HGS = ${fmt(hgs, 2)} %
Компонентный LGS = ${fmt(compLgs, 2)} %   Компонентный HGS = ${fmt(compHgs, 2)} %

${warnings.length ? "Предупреждения:\n- " + warnings.join("\n- ") : "Предупреждений нет."}`,
  };
}
