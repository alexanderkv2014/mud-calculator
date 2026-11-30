import { useState, type ReactNode } from "react";
import { Copy, Check, AlertTriangle, ChevronDown, CircleCheck } from "lucide-react";
import type { Metric } from "@/lib/mud/format";
import { cn } from "@/lib/utils";

/** «Объём, м³» → ["Объём", "м³"]: единицу измерения выносим в поле ввода. */
function splitUnit(label: string): [string, string | null] {
  const i = label.lastIndexOf(", ");
  if (i > 0 && label.length - i - 2 <= 12) return [label.slice(0, i), label.slice(i + 2)];
  return [label, null];
}

const labelClass = "text-xs font-medium text-muted-foreground";
const controlClass =
  "h-11 w-full rounded-lg border border-border bg-input/40 px-3 text-[15px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/50 hover:border-muted-foreground/40 focus:border-primary focus:bg-input/70 focus:ring-2 focus:ring-primary/20";

export function Field({
  label,
  value,
  onChange,
  type = "number",
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: "number" | "text";
  placeholder?: string;
}) {
  const [name, unit] = splitUnit(label);
  return (
    <label className="flex flex-col gap-1.5">
      <span className={labelClass}>{name}</span>
      <span className="relative block">
        <input
          type={type}
          inputMode={type === "number" ? "decimal" : "text"}
          step="any"
          value={value}
          placeholder={placeholder ?? ""}
          onChange={(e) => onChange(e.target.value)}
          className={cn(controlClass, "font-mono", unit && "pr-16")}
        />
        {unit ? (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
            {unit}
          </span>
        ) : null}
      </span>
    </label>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className={labelClass}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={controlClass}>
        {options.map((o) => (
          <option key={o} value={o} className="bg-card text-foreground">
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Metrics({ metrics }: { metrics: Metric[] }) {
  const status = metrics.find((mt) => mt.name === "Обратный расчёт");
  const rest = metrics.filter((mt) => mt !== status);
  const ok = status?.value === "сошёлся";
  return (
    <div className="space-y-3">
      {status ? (
        <div
          className={cn(
            "flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium",
            ok
              ? "border-chart-3/40 bg-chart-3/10 text-chart-3"
              : "border-destructive/50 bg-destructive/10 text-destructive",
          )}
        >
          {ok ? (
            <CircleCheck className="size-4 shrink-0" aria-hidden />
          ) : (
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
          )}
          Обратный расчёт {ok ? "сошёлся: состав согласован" : "не сошёлся: проверьте данные"}
        </div>
      ) : null}
      <div className="grid gap-2.5 sm:grid-cols-2">
        {rest.map((mt, idx) => (
          <div
            key={`${mt.name}-${mt.unit ?? ""}-${idx}`}
            className="rounded-lg border border-border/70 bg-secondary/40 px-3.5 py-3"
          >
            <p className="text-xs text-muted-foreground">{mt.name}</p>
            <p className="mt-1 font-mono text-xl font-semibold tracking-tight text-primary">
              {mt.value}
              {mt.unit ? (
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">{mt.unit}</span>
              ) : null}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-destructive/50 bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  );
}

export function WarningList({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null;
  return (
    <ul className="space-y-1.5">
      {warnings.map((w) => (
        <li
          key={w}
          className="flex items-start gap-2 rounded-lg border border-chart-4/40 bg-chart-4/10 px-3.5 py-2.5 text-sm text-chart-4"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{w}</span>
        </li>
      ))}
    </ul>
  );
}

export function ReportBlock({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!text) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* буфер обмена недоступен */
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card/60">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex items-center gap-2 text-sm font-medium text-foreground transition-colors hover:text-primary"
        >
          <ChevronDown
            className={cn("size-4 transition-transform", open && "rotate-180")}
            aria-hidden
          />
          Подробный расчёт
        </button>
        <button
          type="button"
          onClick={copy}
          className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-primary"
        >
          {copied ? (
            <Check className="size-3.5" aria-hidden />
          ) : (
            <Copy className="size-3.5" aria-hidden />
          )}
          {copied ? "Скопировано" : "Копировать"}
        </button>
      </div>
      {open ? (
        <pre className="max-h-[520px] overflow-auto whitespace-pre-wrap border-t border-border px-3.5 py-3 font-mono text-[12.5px] leading-relaxed text-muted-foreground">
          {text}
        </pre>
      ) : null}
    </div>
  );
}

export function ModuleShell({
  title,
  subtitle,
  inputs,
  results,
}: {
  title: string;
  subtitle: string;
  inputs: ReactNode;
  results: ReactNode;
}) {
  return (
    <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="rounded-2xl border border-border bg-card/70 p-5 shadow-lg shadow-black/10 sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="h-5 w-1 rounded-full bg-primary" aria-hidden />
          <h2 className="text-lg font-semibold tracking-tight text-foreground">{title}</h2>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">{inputs}</div>
      </div>
      <div className="space-y-3 lg:sticky lg:top-16">{results}</div>
    </section>
  );
}
