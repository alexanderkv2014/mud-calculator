export const fmt = (x: number, d = 3): string => (Number.isFinite(x) ? x.toFixed(d) : "—");

export class CalcError extends Error {}

export function toNum(value: string, label: string): number {
  const v = String(value ?? "").trim();
  if (v === "") return 0;
  const n = Number(v.replace(",", "."));
  if (!Number.isFinite(n)) throw new CalcError(`${label}: введите число`);
  return n;
}

export function parseRatio(txt: string): [number, number] {
  const s = String(txt || "").replaceAll(" ", "");
  const parts = s.split("/");
  if (parts.length !== 2) throw new CalcError("ВНО вводится через «/», например 70/30");
  const [a, b] = parts.map((x) => Number(x.replace(",", ".")));
  if (a === undefined || b === undefined || !(a >= 0) || !(b >= 0) || a + b <= 0)
    throw new CalcError("ВНО указано неверно");
  return [a / (a + b), b / (a + b)];
}

export type Metric = { name: string; value: string; unit?: string };
export type CalcResult = { metrics: Metric[]; report: string; warnings: string[] };
