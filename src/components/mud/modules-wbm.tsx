import { useMemo } from "react";
import { calcWbmSolids } from "@/lib/mud/wbm";
import { calcDilution } from "@/lib/mud/dilution";
import { CalcError, toNum, type CalcResult } from "@/lib/mud/format";
import { usePersistentState } from "@/lib/mud/usePersistentState";
import { Field, SelectField, Metrics, ErrorBox, WarningList, ReportBlock, ModuleShell } from "./ui";

type Attempt = { result?: CalcResult; error?: string };

function attempt(fn: () => CalcResult): Attempt {
  try {
    return { result: fn() };
  } catch (e) {
    return { error: e instanceof CalcError ? e.message : "Проверьте введённые данные" };
  }
}

const filled = (...values: string[]) => values.every((v) => v.trim() !== "");

function Results({ state }: { state: Attempt }) {
  if (state.error) return <ErrorBox message={state.error} />;
  if (!state.result)
    return (
      <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
        Введите данные слева — результат появится здесь.
      </div>
    );
  return (
    <>
      <WarningList warnings={state.result.warnings} />
      <Metrics metrics={state.result.metrics} />
      <ReportBlock text={state.result.report} />
    </>
  );
}

/* ---------- РВО: твёрдая фаза ---------- */

export function WbmSolidsModule() {
  const [s, set] = usePersistentState("mud.wbm", {
    mw: "",
    oil: "0",
    oilSg: "0.850",
    water: "",
    cl: "0",
    mbt: "",
  });
  const f = (k: keyof typeof s) => (v: string) => set((p) => ({ ...p, [k]: v }));

  const state = useMemo<Attempt>(() => {
    if (!filled(s.mw, s.water)) return {};
    return attempt(() =>
      calcWbmSolids({
        mw: toNum(s.mw, "Плотность раствора"),
        oil: toNum(s.oil, "Нефть по реторте"),
        oilSg: toNum(s.oilSg, "Плотность нефти"),
        water: toNum(s.water, "Вода по реторте"),
        cl: toNum(s.cl, "Хлориды"),
        mbt: toNum(s.mbt, "МБТ"),
      }),
    );
  }, [s]);

  return (
    <ModuleShell
      title="Твёрдая фаза РВО"
      subtitle="LGS, HGS, бентонит и выбуренная порода по данным реторты, хлоридов и МБТ (API RP 13B-1)."
      inputs={
        <>
          <Field label="Плотность раствора, г/см³" value={s.mw} onChange={f("mw")} />
          <Field label="Вода по реторте, %" value={s.water} onChange={f("water")} />
          <Field label="Хлориды фильтрата, мг/л" value={s.cl} onChange={f("cl")} />
          <Field label="МБТ, мл/мл раствора" value={s.mbt} onChange={f("mbt")} />
          <Field label="Нефть по реторте, %" value={s.oil} onChange={f("oil")} />
          <Field label="Плотность нефти, г/см³" value={s.oilSg} onChange={f("oilSg")} />
        </>
      }
      results={<Results state={state} />}
    />
  );
}

/* ---------- Разбавление (РУО и РВО) ---------- */

const MODES = ["Снизить плотность", "Снизить LGS"] as const;

export function DilutionModule() {
  const [s, set] = usePersistentState("mud.dilution", {
    mode: MODES[0] as string,
    V: "",
    rho: "",
    lgs: "",
    target: "",
    rhoDiluent: "1.000",
  });
  const f = (k: keyof typeof s) => (v: string) => set((p) => ({ ...p, [k]: v }));
  const byLgs = s.mode === MODES[1];

  const state = useMemo<Attempt>(() => {
    if (!filled(s.V, s.rho, s.target) || (byLgs && !filled(s.lgs))) return {};
    return attempt(() =>
      calcDilution({
        mode: byLgs ? "lgs" : "density",
        V: toNum(s.V, "Объём"),
        rho: toNum(s.rho, "Плотность раствора"),
        lgs: toNum(s.lgs, "LGS"),
        target: toNum(s.target, byLgs ? "Целевой LGS" : "Целевая плотность"),
        rhoDiluent: toNum(s.rhoDiluent, "Плотность разбавителя"),
      }),
    );
  }, [s, byLgs]);

  return (
    <ModuleShell
      title="Разбавление"
      subtitle="Сколько воды (РВО) или базового масла (РУО) добавить и сколько раствора слить, чтобы объём не вырос."
      inputs={
        <>
          <SelectField label="Цель" value={s.mode} onChange={f("mode")} options={[...MODES]} />
          <Field label="Объём системы, м³" value={s.V} onChange={f("V")} />
          <Field label="Плотность раствора, г/см³" value={s.rho} onChange={f("rho")} />
          {byLgs ? <Field label="LGS сейчас, %" value={s.lgs} onChange={f("lgs")} /> : null}
          <Field
            label={byLgs ? "Целевой LGS, %" : "Целевая плотность, г/см³"}
            value={s.target}
            onChange={f("target")}
          />
          <Field
            label="Плотность разбавителя, г/см³"
            value={s.rhoDiluent}
            onChange={f("rhoDiluent")}
          />
        </>
      }
      results={<Results state={state} />}
    />
  );
}
