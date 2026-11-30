import { describe, expect, it } from "vitest";
import { brineDensity, brineVolumeFactor, calcWbmSolids } from "./wbm";
import { CalcError } from "./format";

type R = ReturnType<typeof calcWbmSolids>;
const val = (r: R, name: string, unit?: string) =>
  r.metrics.find((x) => x.name === name && x.unit === unit)?.value ?? "";

describe("calcWbmSolids", () => {
  const base = { mw: 1.4, oil: 0, water: 85, cl: 20000, mbt: 5 };

  it("поправки на соль для 20 000 мг/л Cl⁻", () => {
    expect(brineVolumeFactor(20000)).toBeCloseTo(1.0085, 3);
    expect(brineDensity(20000)).toBeCloseTo(1.0236, 3);
  });

  it("совпадает с ручным расчётом", () => {
    const r = calcWbmSolids(base);
    expect(Number(val(r, "Взвешенные твёрдые", "%"))).toBeCloseTo(14.28, 2);
    expect(Number(val(r, "LGS", "%"))).toBeCloseTo(4.82, 2);
    expect(Number(val(r, "HGS", "%"))).toBeCloseTo(9.46, 2);
    expect(Number(val(r, "Выбуренная порода", "%"))).toBeCloseTo(2.07, 2);
  });

  it("обратный расчёт сходится", () => {
    expect(val(calcWbmSolids(base), "Обратный расчёт")).toBe("сошёлся");
  });

  it("при ASG вне диапазона предупреждает и не сходится", () => {
    const r = calcWbmSolids({ ...base, mw: 1.2 });
    expect(val(r, "Обратный расчёт")).toBe("НЕ сошёлся");
    expect(r.warnings.length).toBeGreaterThan(0);
  });

  it("отклоняет неверные данные", () => {
    expect(() => calcWbmSolids({ ...base, water: 0 })).toThrow(CalcError);
  });
});
