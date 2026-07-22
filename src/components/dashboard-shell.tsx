"use client";

import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import {
  FilterSegmentedControl,
  type FilterOption,
} from "@/components/filter-segmented-control";
import { InvestmentBarChart } from "@/components/investment-bar-chart";
import { KpiCard } from "@/components/kpi-card";
import {
  buildTrafficFilterWindow,
  createDefaultCustomDateRange,
  formatCurrency,
  summarizeTrafficCosts,
  type CustomDateRange,
  type DashboardRangeId,
  type TrafficCostRow,
} from "@/utils/dashboard-traffic";

const IDLE_TIMEOUT_MINUTES = Number(
  process.env.NEXT_PUBLIC_SESSION_IDLE_TIMEOUT_MINUTES ?? "120",
);
const IDLE_TIMEOUT_MS = IDLE_TIMEOUT_MINUTES * 60 * 1000;
const LAST_ACTIVITY_KEY = "gabriel-dashboard:last-activity";

type DashboardShellProps = {
  email: string | null;
};

type TrafficCostsResponse = {
  rows?: TrafficCostRow[];
  error?: string;
};

type ScheduledOrdersResponse = {
  count?: number;
  totalValue?: number;
  averageTicket?: number;
  error?: string;
};

const RANGE_OPTIONS: FilterOption[] = [
  { id: "today", label: "Hoje" },
  { id: "yesterday", label: "Ontem" },
  { id: "sevenDays", label: "7 Dias" },
  { id: "month", label: "Mes" },
  { id: "general", label: "Geral" },
  { id: "custom", label: "Data customizada", icon: <CalendarIcon /> },
];

function DashboardIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="3" width="8" height="8" rx="2" />
      <rect x="13" y="3" width="8" height="5" rx="2" />
      <rect x="13" y="10" width="8" height="11" rx="2" />
      <rect x="3" y="13" width="8" height="8" rx="2" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M15 3h3a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-3" />
      <path d="M10 17l5-5-5-5" />
      <path d="M15 12H3" />
    </svg>
  );
}

export function DashboardShell({ email }: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [rangeFilter, setRangeFilter] = useState<DashboardRangeId>("general");
  const [customDateRange, setCustomDateRange] = useState<CustomDateRange>(() =>
    createDefaultCustomDateRange(),
  );
  const [trafficRows, setTrafficRows] = useState<TrafficCostRow[]>([]);
  const [scheduledOrdersCount, setScheduledOrdersCount] = useState(0);
  const [scheduledOrdersRevenue, setScheduledOrdersRevenue] = useState(0);
  const [scheduledOrdersAverageTicket, setScheduledOrdersAverageTicket] = useState(0);
  const [trafficLoading, setTrafficLoading] = useState(true);
  const [trafficError, setTrafficError] = useState<string | null>(null);
  const lastActivityRef = useRef(0);
  const expiredRef = useRef(false);
  const trafficWindow = useMemo(
    () => buildTrafficFilterWindow(rangeFilter, customDateRange),
    [customDateRange, rangeFilter],
  );
  const trafficSummary = useMemo(
    () => summarizeTrafficCosts(trafficRows, trafficWindow),
    [trafficRows, trafficWindow],
  );
  const chartSuggestedMax = useMemo(() => {
    if (trafficSummary.maxAmount <= 0) {
      return 100;
    }

    return Math.ceil((trafficSummary.maxAmount * 1.15) / 10) * 10;
  }, [trafficSummary.maxAmount]);
  const cpaValue = useMemo(() => {
    if (scheduledOrdersCount <= 0) {
      return "--";
    }

    return formatCurrency(trafficSummary.totalAmount / scheduledOrdersCount);
  }, [scheduledOrdersCount, trafficSummary.totalAmount]);
  const roasValue = useMemo(() => {
    if (trafficSummary.totalAmount <= 0 || scheduledOrdersRevenue <= 0) {
      return "--";
    }

    return `${(scheduledOrdersRevenue / trafficSummary.totalAmount).toFixed(2)}x`;
  }, [scheduledOrdersRevenue, trafficSummary.totalAmount]);
  const averageTicketValue = useMemo(() => {
    if (scheduledOrdersAverageTicket <= 0) {
      return "--";
    }

    return formatCurrency(scheduledOrdersAverageTicket);
  }, [scheduledOrdersAverageTicket]);

  useEffect(() => {
    const supabase = createClient();

    const readLastActivity = () => {
      const stored = window.localStorage.getItem(LAST_ACTIVITY_KEY);
      const parsed = stored ? Number.parseInt(stored, 10) : Date.now();
      return Number.isFinite(parsed) ? parsed : Date.now();
    };

    const writeLastActivity = () => {
      const now = Date.now();

      if (now - lastActivityRef.current < 1000) {
        return;
      }

      lastActivityRef.current = now;
      window.localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
    };

    const expireSession = async () => {
      if (expiredRef.current) {
        return;
      }

      expiredRef.current = true;
      window.localStorage.removeItem(LAST_ACTIVITY_KEY);
      await supabase.auth.signOut();
      router.replace("/auth/login?reason=idle");
    };

    const checkIdle = async () => {
      const latestActivity = readLastActivity();
      lastActivityRef.current = latestActivity;

      if (Date.now() - latestActivity >= IDLE_TIMEOUT_MS) {
        await expireSession();
      }
    };

    const handleActivity = () => {
      if (document.visibilityState === "hidden") {
        return;
      }

      writeLastActivity();
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkIdle().then(() => {
          if (!expiredRef.current) {
            writeLastActivity();
          }
        });
      }
    };

    const handleFocus = () => {
      void checkIdle().then(() => {
        if (!expiredRef.current) {
          writeLastActivity();
        }
      });
    };

    lastActivityRef.current = readLastActivity();
    writeLastActivity();

    const interval = window.setInterval(() => {
      void checkIdle();
    }, 60 * 1000);

    window.addEventListener("pointerdown", handleActivity);
    window.addEventListener("keydown", handleActivity);
    window.addEventListener("scroll", handleActivity, { passive: true });
    window.addEventListener("touchstart", handleActivity, { passive: true });
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("pointerdown", handleActivity);
      window.removeEventListener("keydown", handleActivity);
      window.removeEventListener("scroll", handleActivity);
      window.removeEventListener("touchstart", handleActivity);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDashboardData() {
      setTrafficLoading(true);
      setTrafficError(null);

      try {
        const [trafficResponse, scheduledOrdersResponse] = await Promise.all([
          fetch(
            `/api/dashboard/traffic-costs?trafficStartDate=${
              encodeURIComponent(trafficWindow.businessStartDate)
            }&trafficEndDateExclusive=${
              encodeURIComponent(trafficWindow.businessEndDateExclusive)
            }`,
            {
              signal: controller.signal,
              cache: "no-store",
            },
          ),
          fetch(
            `/api/dashboard/scheduled-orders?startDate=${
              encodeURIComponent(trafficWindow.businessStartDate)
            }&endDateExclusive=${
              encodeURIComponent(trafficWindow.businessEndDateExclusive)
            }`,
            {
              signal: controller.signal,
              cache: "no-store",
            },
          ),
        ]);

        const trafficPayload = await trafficResponse.json() as TrafficCostsResponse;
        const scheduledOrdersPayload =
          await scheduledOrdersResponse.json() as ScheduledOrdersResponse;

        if (!trafficResponse.ok) {
          throw new Error(trafficPayload.error ?? "Unable to load traffic costs.");
        }

        if (!scheduledOrdersResponse.ok) {
          throw new Error(
            scheduledOrdersPayload.error ?? "Unable to load scheduled orders.",
          );
        }

        setTrafficRows(Array.isArray(trafficPayload.rows) ? trafficPayload.rows : []);
        setScheduledOrdersCount(
          typeof scheduledOrdersPayload.count === "number"
            ? scheduledOrdersPayload.count
            : 0,
        );
        setScheduledOrdersRevenue(
          typeof scheduledOrdersPayload.totalValue === "number"
            ? scheduledOrdersPayload.totalValue
            : 0,
        );
        setScheduledOrdersAverageTicket(
          typeof scheduledOrdersPayload.averageTicket === "number"
            ? scheduledOrdersPayload.averageTicket
            : 0,
        );
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        setTrafficRows([]);
        setScheduledOrdersCount(0);
        setScheduledOrdersRevenue(0);
        setScheduledOrdersAverageTicket(0);
        setTrafficError(
          error instanceof Error
            ? error.message
            : "Unable to load dashboard data.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setTrafficLoading(false);
        }
      }
    }

    void loadDashboardData();

    return () => {
      controller.abort();
    };
  }, [trafficWindow.businessEndDateExclusive, trafficWindow.businessStartDate]);

  async function handleLogout() {
    const supabase = createClient();

    setBusy(true);
    window.localStorage.removeItem(LAST_ACTIVITY_KEY);

    try {
      await supabase.auth.signOut();
      router.replace("/auth/login");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden px-2 py-2 sm:px-3 lg:pl-80">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.22),_transparent_34%),radial-gradient(circle_at_bottom_right,_rgba(37,99,235,0.18),_transparent_30%)]" />
      <div className="relative mx-auto flex min-h-screen w-full max-w-none flex-col gap-3 lg:pr-3 lg:pt-2 lg:pb-2">
        <aside className="w-full rounded-[1.2rem] border border-white/10 bg-slate-950/82 p-4 shadow-[0_24px_80px_rgba(2,6,23,0.35)] backdrop-blur lg:fixed lg:top-0 lg:left-0 lg:flex lg:h-screen lg:w-72 lg:flex-col lg:rounded-none lg:border-r lg:border-t-0 lg:border-b-0 lg:border-l-0 lg:p-5">
          <nav className="lg:mt-2">
            <Link
              href="/dashboard"
              className={`flex items-center gap-3 rounded-[1rem] border px-4 py-3 text-sm font-medium transition ${
                pathname === "/dashboard"
                  ? "border-sky-400/35 bg-sky-400/15 text-white"
                  : "border-white/8 bg-white/5 text-slate-300 hover:border-sky-400/20 hover:bg-white/8 hover:text-white"
              }`}
            >
              <DashboardIcon />
              <span>Dashboard</span>
            </Link>
          </nav>

          <div className="mt-6 border-t border-white/8 pt-4 lg:mt-auto lg:pt-5">
            {email ? (
              <p className="truncate text-sm text-slate-300">{email}</p>
            ) : null}

            <button
              type="button"
              onClick={handleLogout}
              disabled={busy}
              className="mt-4 inline-flex w-full items-center justify-center gap-3 rounded-[1rem] border border-white/10 bg-white/5 px-4 py-3 text-sm font-medium text-white transition hover:border-sky-400/40 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <LogoutIcon />
              <span>{busy ? "Saindo..." : "Sair"}</span>
            </button>
          </div>
        </aside>

        <section className="flex-1 rounded-[1.4rem] border border-white/10 bg-slate-950/72 p-6 shadow-[0_24px_80px_rgba(2,6,23,0.5)] backdrop-blur lg:min-h-[calc(100vh-1rem)] lg:p-8">
          <div className="flex flex-col gap-6">
            <header className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
              <div>
                <p className="text-sm uppercase tracking-[0.25em] text-slate-400">
                  Dashboard
                </p>
                <h1 className="mt-3 text-3xl font-semibold text-white">Trafego Pago</h1>
              </div>

              <div className="flex flex-col gap-3 xl:min-w-[540px] xl:items-end">
                <FilterSegmentedControl
                  options={RANGE_OPTIONS}
                  value={rangeFilter}
                  onChange={(value) => {
                    startTransition(() => {
                      setRangeFilter(value as DashboardRangeId);
                    });
                  }}
                />

                {rangeFilter === "custom" ? (
                  <div className="grid w-full gap-3 rounded-[1rem] border border-white/10 bg-slate-950/60 p-3 sm:grid-cols-2 xl:max-w-[420px]">
                    <label className="flex flex-col gap-2 text-xs font-medium uppercase tracking-[0.18em] text-slate-400">
                      <span>Inicio</span>
                      <input
                        type="date"
                        value={customDateRange.startDate}
                        onChange={(event) => {
                          setCustomDateRange((current) => ({
                            ...current,
                            startDate: event.target.value,
                          }));
                        }}
                        className="rounded-[0.9rem] border border-white/10 bg-white/5 px-3 py-2 text-sm font-medium text-white outline-none transition focus:border-sky-400/50 focus:bg-white/8"
                      />
                    </label>
                    <label className="flex flex-col gap-2 text-xs font-medium uppercase tracking-[0.18em] text-slate-400">
                      <span>Fim</span>
                      <input
                        type="date"
                        value={customDateRange.endDate}
                        onChange={(event) => {
                          setCustomDateRange((current) => ({
                            ...current,
                            endDate: event.target.value,
                          }));
                        }}
                        className="rounded-[0.9rem] border border-white/10 bg-white/5 px-3 py-2 text-sm font-medium text-white outline-none transition focus:border-sky-400/50 focus:bg-white/8"
                      />
                    </label>
                  </div>
                ) : null}
              </div>
            </header>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <KpiCard
                title="Valor Investido"
                value={trafficLoading ? "Carregando..." : formatCurrency(trafficSummary.totalAmount)}
                icon={<InvestmentIcon />}
                iconClassName="bg-[linear-gradient(135deg,#ff7a18_0%,#ff5e00_100%)]"
                valueClassName="text-orange-400"
              />
              <KpiCard
                title="Quantidade de agendamentos"
                value={trafficLoading ? "Carregando..." : String(scheduledOrdersCount)}
                icon={<SchedulingIcon />}
                iconClassName="bg-[linear-gradient(135deg,#38bdf8_0%,#2563eb_100%)]"
                valueClassName="text-sky-300"
              />
              <KpiCard
                title="CPA (Custo por aquisicao)"
                value={trafficLoading ? "Carregando..." : cpaValue}
                icon={<CpaIcon />}
                iconClassName="bg-[linear-gradient(135deg,#8b5cf6_0%,#6d28d9_100%)]"
                valueClassName="text-violet-400"
              />
              <KpiCard
                title="Valor Faturado (Vendas)"
                value={trafficLoading ? "Carregando..." : formatCurrency(scheduledOrdersRevenue)}
                icon={<RevenueIcon />}
                iconClassName="bg-[linear-gradient(135deg,#35c759_0%,#16a34a_100%)]"
                valueClassName="text-emerald-400"
              />
              <KpiCard
                title="ROAS"
                value={trafficLoading ? "Carregando..." : roasValue}
                icon={<RoasIcon />}
                iconClassName="bg-[linear-gradient(135deg,#14b8a6_0%,#0f766e_100%)]"
                valueClassName="text-teal-400"
              />
              <KpiCard
                title="Ticket Medio"
                value={trafficLoading ? "Carregando..." : averageTicketValue}
                icon={<TicketIcon />}
                iconClassName="bg-[linear-gradient(135deg,#60a5fa_0%,#2563eb_100%)]"
                valueClassName="text-sky-300"
              />
            </div>

            <article className="rounded-[1.4rem] border border-white/10 bg-slate-950/72 p-6 shadow-[0_20px_50px_rgba(2,6,23,0.25)] backdrop-blur sm:p-7">
              <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
                <div>
                  <h2 className="text-2xl font-semibold text-white">Custos de Trafego</h2>
                  <p className="mt-2 text-sm text-slate-400">
                    {trafficWindow.description}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-3 xl:min-w-[420px]">
                  <MetricPill
                    label="Periodo"
                    value={trafficWindow.label}
                  />
                  <MetricPill
                    label={trafficWindow.granularity === "hour" ? "Media por hora" : "Media por dia"}
                    value={trafficLoading ? "..." : formatCurrency(trafficSummary.averageAmount)}
                  />
                  <MetricPill
                    label="Registros"
                    value={trafficLoading ? "..." : String(trafficSummary.rowsCount)}
                  />
                </div>
              </div>

              <div className="mt-8">
                {trafficError ? (
                  <StatusPanel
                    title="Falha ao carregar painel"
                    description="A consulta ao Supabase nao retornou dados para esta visualizacao."
                    tone="error"
                    detail={trafficError}
                  />
                ) : trafficLoading ? (
                  <StatusPanel
                    title="Atualizando grafico"
                    description="Buscando custos de trafego e quantidade de agendamentos do periodo selecionado."
                    tone="loading"
                  />
                ) : (
                  <>
                    <InvestmentBarChart
                      labels={trafficSummary.points.map((point) => point.label)}
                      values={trafficSummary.points.map((point) => point.value)}
                      breakdowns={trafficSummary.points.map((point) => point.breakdown)}
                      tooltipLabel="Custo de trafego"
                      yAxisLabel={trafficWindow.granularity === "hour" ? "Custo por hora" : "Custo por dia"}
                      suggestedMax={chartSuggestedMax}
                    />

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[1rem] border border-white/8 bg-white/[0.03] px-4 py-3 text-sm text-slate-300">
                      <span>
                        {trafficSummary.totalAmount > 0
                          ? `Total do periodo: ${formatCurrency(trafficSummary.totalAmount)}`
                          : "Nenhum custo de trafego encontrado no periodo selecionado."}
                      </span>
                      <span className="text-slate-400">
                        Pico: {formatCurrency(trafficSummary.maxAmount)} por {trafficWindow.granularity === "hour" ? "hora" : "dia"}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </article>
          </div>
        </section>
      </div>
    </main>
  );
}

function CalendarIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="4" width="18" height="17" rx="3" />
      <path d="M16 2v4" />
      <path d="M8 2v4" />
      <path d="M3 10h18" />
    </svg>
  );
}

function InvestmentIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 18h18" />
      <path d="M7 18V9" />
      <path d="M12 18V5" />
      <path d="M17 18v-7" />
    </svg>
  );
}

function SchedulingIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="4" width="18" height="17" rx="3" />
      <path d="M8 2v4" />
      <path d="M16 2v4" />
      <path d="M3 10h18" />
      <path d="M8 14h3" />
      <path d="M8 18h8" />
    </svg>
  );
}

function RevenueIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3v18" />
      <path d="M16.5 7.5A4.5 4.5 0 0 0 12 5c-2.5 0-4.5 1.34-4.5 3s2 3 4.5 3 4.5 1.34 4.5 3-2 3-4.5 3a4.5 4.5 0 0 1-4.5-2.5" />
    </svg>
  );
}

function CpaIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 7h5l3 5 3-3 5 8" />
      <path d="M19 9V4h-5" />
    </svg>
  );
}

function RoasIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 16l6-6 4 4 6-7" />
      <path d="M20 10V4h-6" />
    </svg>
  );
}

function TicketIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z" />
      <path d="M9 6v12" />
    </svg>
  );
}

function MetricPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[1rem] border border-white/8 bg-white/[0.03] px-4 py-3">
      <p className="text-[0.68rem] uppercase tracking-[0.18em] text-slate-500">
        {label}
      </p>
      <p className="mt-2 text-sm font-medium text-white">{value}</p>
    </div>
  );
}

function StatusPanel({
  title,
  description,
  tone,
  detail,
}: {
  title: string;
  description: string;
  tone: "loading" | "error";
  detail?: string;
}) {
  return (
    <div className={`flex min-h-[320px] items-center justify-center rounded-[1.2rem] border px-6 py-10 text-center sm:min-h-[380px] ${
      tone === "error"
        ? "border-rose-400/20 bg-rose-500/10"
        : "border-sky-400/15 bg-sky-500/10"
    }`}
    >
      <div className="max-w-lg">
        <h3 className="text-lg font-semibold text-white">{title}</h3>
        <p className="mt-3 text-sm text-slate-300">{description}</p>
        {detail ? (
          <p className="mt-3 text-xs text-slate-400">{detail}</p>
        ) : null}
      </div>
    </div>
  );
}
