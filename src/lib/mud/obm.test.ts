import { describe, expect, it } from "vitest";
import { calcMix, calcOwr } from "./obm";
import { CalcError } from "./format";

type R = ReturnType<typeof calcOwr>;
const val = (r: R, name: string) => r.metrics.find((x) => x.name === name)?.value ?? "";
const num = (r: R, name: string) => Number(val(r, name));

describe("calcOwr", () => {
  it("совпадает с ручным расчётом (350 м³, 1,40 г/см³, 70/30 → 75/25)", () => {
    const r = calcOwr({
      V: 350,
      rhoFact: 1.4,
      water: 30,
      oil: 70,
      oilSg: 0.84,
      rhoTarget: 1.4,
      target: "75/25",
    });
    expect(num(r, "Масло добавить")).toBeCloseTo(70, 3);
    expect(num(r, "Барит (или)")).toBeCloseTo(58800, 0);
    expect(num(r, "Мел (или)")).toBeCloseTo(81415.4, 0);
  });

  it("учитывает плотность добавляемой водной фазы", () => {
    const base = {
      V: 100,
      rhoFact: 1.2,
      water: 10,
      oil: 70,
      oilSg: 0.85,
      rhoTarget: 1.2,
      target: "70/30",
    };
    expect(num(calcOwr(base), "Барит (или)")).toBeCloseTo(5600, 0);
    expect(num(calcOwr({ ...base, waterSg: 1.2 }), "Барит (или)")).toBe(0);
  });

  it("сообщает, что плотность выше плотности барита", () => {
    const r = calcOwr({
      V: 100,
      rhoFact: 1.2,
      water: 30,
      oil: 70,
      oilSg: 0.85,
      rhoTarget: 4.3,
      target: "70/30",
    });
    expect(val(r, "Барит (или)")).toBe("недостижимо");
  });

  it("отклоняет неверное ВНО", () => {
    expect(() =>
      calcOwr({
        V: 100,
        rhoFact: 1.2,
        water: 30,
        oil: 70,
        oilSg: 0.85,
        rhoTarget: 1.3,
        target: "100/0",
      }),
    ).toThrow(CalcError);
  });
});

describe("calcMix", () => {
  const base = { v1: 100, rho1: 1.2, owr1: "70/30", v2: 100, rho2: 1.8, owr2: "80/20" };

  it("считает плотность и объём", () => {
    const r = calcMix(base);
    expect(val(r, "Итоговая плотность")).toBe("1.500");
    expect(val(r, "Итоговый объём")).toBe("200.000");
  });

  it("учитывает твёрдую фазу при расчёте ВНО", () => {
    expect(val(calcMix(base), "Итоговое ВНО")).toBe("75.0/25.0");
    expect(val(calcMix({ ...base, solids1: 10, solids2: 35 }), "Итоговое ВНО")).toBe("74.2/25.8");
  });
});
