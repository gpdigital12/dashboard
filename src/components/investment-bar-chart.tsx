"use client";

import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  LinearScale,
  Tooltip,
  type TooltipItem,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { formatCompactCurrency, formatCurrency } from "@/utils/dashboard-traffic";

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip);

type InvestmentBarChartProps = {
  labels: string[];
  values: number[];
  breakdowns?: Array<Array<{ origin: string; value: number }>>;
  tooltipLabel?: string;
  yAxisLabel?: string;
  suggestedMax?: number;
};

export function InvestmentBarChart({
  labels,
  values,
  breakdowns = [],
  tooltipLabel = "Investimento",
  yAxisLabel = "Investimento",
  suggestedMax,
}: InvestmentBarChartProps) {
  return (
    <div className="h-[320px] w-full sm:h-[380px]">
      <Bar
        data={{
          labels,
          datasets: [
            {
              data: values,
              backgroundColor: "rgba(90, 146, 255, 0.92)",
              hoverBackgroundColor: "rgba(123, 173, 255, 1)",
              borderRadius: 8,
              borderSkipped: false,
              maxBarThickness: 40,
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              display: false,
            },
            tooltip: {
              displayColors: false,
              backgroundColor: "rgba(7, 17, 31, 0.96)",
              borderColor: "rgba(79, 163, 255, 0.25)",
              borderWidth: 1,
              padding: 12,
              bodySpacing: 6,
              titleSpacing: 8,
              callbacks: {
                title(items: TooltipItem<"bar">[]) {
                  return items[0]?.label ?? "";
                },
                label(context: TooltipItem<"bar">) {
                  return `${tooltipLabel}: ${formatCurrency(context.parsed.y ?? 0)}`;
                },
                afterLabel(context: TooltipItem<"bar">) {
                  const breakdown = breakdowns[context.dataIndex] ?? [];

                  if (breakdown.length === 0) {
                    return [];
                  }

                  return [
                    "",
                    ...breakdown.map((entry) =>
                      `${entry.origin}: ${formatCurrency(entry.value)}`
                    ),
                  ];
                },
              },
            },
          },
          scales: {
            x: {
              grid: {
                display: false,
              },
              border: {
                display: false,
              },
              ticks: {
                color: "rgba(148, 163, 184, 0.9)",
                maxRotation: 0,
                autoSkip: true,
              },
            },
            y: {
              beginAtZero: true,
              suggestedMax,
              title: {
                display: true,
                text: yAxisLabel,
                color: "rgba(148, 163, 184, 0.82)",
                padding: {
                  bottom: 12,
                },
              },
              grid: {
                color: "rgba(87, 107, 149, 0.2)",
              },
              border: {
                display: false,
              },
              ticks: {
                color: "rgba(148, 163, 184, 0.9)",
                callback(value) {
                  return formatCompactCurrency(Number(value));
                },
              },
            },
          },
        }}
      />
    </div>
  );
}
