import { describe, expect, it } from "vitest";
import { calcDilution } from "./dilution";
import { CalcError } from "./format";

type R = ReturnType<typeof calcDilution>;
const num = (r: R, name: string) => Number(r.metrics.find((x) => x.name === name)?.value);

describe("calcDilution", () => {
  it("снижает плотность 1,30 → 1,20 водой (300 м³)", () => {
    const r = calcDilution({ mode: "density", V: 300, rho: 1.3, target: 1.2 });
    expect(num(r, "Добавить разбавителя")).toBeCloseTo(150, 2);
    expect(num(r, "Объём после разбавления")).toBeCloseTo(450, 2);
    expect(num(r, "Плотность после")).toBeCloseTo(1.2, 3);
  });

  it("снижает LGS 6 % → 4 % (300 м³)", () => {
    const r = calcDilution({ mode: "lgs", V: 300, rho: 1.3, lgs: 6, target: 4 });
    expect(num(r, "Добавить разбавителя")).toBeCloseTo(150, 2);
    expect(num(r, "LGS после")).toBeCloseTo(4, 2);
    expect(num(r, "Слить перед разбавлением (объём без роста)")).toBeCloseTo(100, 2);
  });

  it("отклоняет цель выше текущего значения", () => {
    expect(() => calcDilution({ mode: "density", V: 100, rho: 1.2, target: 1.3 })).toThrow(
      CalcError,
    );
    expect(() => calcDilution({ mode: "lgs", V: 100, rho: 1.2, lgs: 4, target: 5 })).toThrow(
      CalcError,
    );
  });
});
