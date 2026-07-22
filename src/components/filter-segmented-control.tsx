import type { ReactNode } from "react";

export type FilterOption = {
  id: string;
  label: string;
  icon?: ReactNode;
};

type FilterSegmentedControlProps = {
  label?: string;
  options: FilterOption[];
  value: string;
  onChange: (value: string) => void;
};

export function FilterSegmentedControl({
  label,
  options,
  value,
  onChange,
}: FilterSegmentedControlProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {label ? (
        <span className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-400">
          {label}
        </span>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 rounded-[1.1rem] border border-white/10 bg-slate-950/72 p-1.5">
        {options.map((option) => {
          const active = option.id === value;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onChange(option.id)}
              aria-pressed={active}
              className={`inline-flex items-center gap-2 rounded-[0.9rem] px-4 py-2 text-sm font-medium transition ${
                active
                  ? "bg-sky-500 text-white shadow-[0_8px_24px_rgba(37,99,235,0.35)]"
                  : "text-slate-300 hover:bg-white/8 hover:text-white"
              }`}
            >
              {option.icon ? <span className="shrink-0">{option.icon}</span> : null}
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}