import type { ReactNode } from "react";

type KpiCardProps = {
  title: string;
  value: string;
  icon: ReactNode;
  iconClassName: string;
  valueClassName: string;
};

export function KpiCard({
  title,
  value,
  icon,
  iconClassName,
  valueClassName,
}: KpiCardProps) {
  return (
    <article className="rounded-[1.4rem] border border-white/10 bg-slate-950/72 p-6 shadow-[0_20px_50px_rgba(2,6,23,0.25)] backdrop-blur">
      <div className="flex items-center gap-4">
        <div
          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-[1rem] text-white ${iconClassName}`}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-slate-400">{title}</p>
          <p className={`mt-2 text-3xl font-semibold tracking-tight ${valueClassName}`}>
            {value}
          </p>
        </div>
      </div>
    </article>
  );
}