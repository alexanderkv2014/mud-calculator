import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  OwrModule,
  WeightModule,
  MixModule,
  RuoModule,
  CuttingsModule,
  PrepModule,
} from "@/components/mud/modules";
import { WbmSolidsModule, DilutionModule } from "@/components/mud/modules-wbm";
import { usePersistentState } from "@/lib/mud/usePersistentState";
import { cn } from "@/lib/utils";

const TITLE = "MUD FLUID — калькулятор буровых растворов (РУО и РВО)";
const DESCRIPTION =
  "Инженерные расчёты буровых растворов на углеводородной (РУО, OBM) и водной (РВО, WBM) основе: ВНО, утяжеление, смешивание, разбавление, LGS/HGS, приготовление.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
    ],
  }),
  component: Index,
});

type MudType = "obm" | "wbm";
type Tab = { id: string; label: string; node: ReactNode };

const TYPES: { id: MudType; label: string; hint: string }[] = [
  { id: "obm", label: "РУО", hint: "OBM · на углеводородной основе" },
  { id: "wbm", label: "РВО", hint: "WBM · на водной основе" },
];

const TABS: Record<MudType, Tab[]> = {
  obm: [
    { id: "owr", label: "Желаемое ВНО", node: <OwrModule /> },
    { id: "weight", label: "Утяжеление", node: <WeightModule /> },
    { id: "mix", label: "Смешивание", node: <MixModule /> },
    { id: "dilution", label: "Разбавление", node: <DilutionModule /> },
    { id: "ruo", label: "LGS / HGS", node: <RuoModule /> },
    { id: "cuttings", label: "Выбуренная порода", node: <CuttingsModule /> },
    { id: "prep", label: "Приготовление", node: <PrepModule /> },
  ],
  wbm: [
    { id: "wbm", label: "Твёрдая фаза", node: <WbmSolidsModule /> },
    { id: "weight", label: "Утяжеление", node: <WeightModule /> },
    { id: "dilution", label: "Разбавление", node: <DilutionModule /> },
    { id: "prep", label: "Приготовление", node: <PrepModule /> },
  ],
};

function Index() {
  const [nav, setNav] = usePersistentState("mud.nav", { type: "obm" as MudType, tab: "owr" });
  const type: MudType = nav.type === "wbm" ? "wbm" : "obm";
  const tabs = TABS[type];
  const active = tabs.find((t) => t.id === nav.tab) ?? tabs[0]!;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-gradient-to-b from-card/70 to-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-5 px-4 py-8 sm:px-6">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-primary">
              инженерные расчёты
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              MUD FLUID
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Калькулятор буровых растворов по методикам API RP 13B-1 и 13B-2. Результаты
              пересчитываются мгновенно, а введённые значения сохраняются на устройстве.
            </p>
          </div>
          <div
            role="tablist"
            aria-label="Тип раствора"
            className="inline-flex rounded-xl border border-border bg-secondary/40 p-1"
          >
            {TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={type === t.id}
                title={t.hint}
                onClick={() => setNav({ type: t.id, tab: TABS[t.id][0]!.id })}
                className={cn(
                  "rounded-lg px-5 py-2 text-sm font-semibold transition-colors",
                  type === t.id
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <nav className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur">
        <div
          role="tablist"
          aria-label="Расчёты"
          className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 sm:px-6"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active.id === t.id}
              onClick={() => setNav((p) => ({ ...p, tab: t.id }))}
              className={cn(
                "shrink-0 border-b-2 px-3 py-3 text-sm font-medium transition-colors",
                active.id === t.id
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{active.node}</main>

      <footer className="border-t border-border px-4 py-6 text-center text-xs text-muted-foreground">
        Результаты — инженерная оценка. Ключевые дозировки проверяйте лабораторно.
      </footer>
    </div>
  );
}
