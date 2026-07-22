export type DashboardRangeId =
  | "today"
  | "yesterday"
  | "sevenDays"
  | "month"
  | "general"
  | "custom";

export type TrafficGranularity = "hour" | "day";

export type CustomDateRange = {
  startDate: string;
  endDate: string;
};

export type TrafficCostRow = {
  id: string;
  amount: number | string;
  occurred_at: string | null;
  created_at: string | null;
  origin: string | null;
  category: string | null;
  business_date?: string | null;
};

export type TrafficCostBucket = {
  key: string;
  label: string;
  startIso: string;
  endIso: string;
};

export type TrafficFilterWindow = {
  rangeId: DashboardRangeId;
  label: string;
  description: string;
  granularity: TrafficGranularity;
  startIso: string;
  endIso: string;
  businessStartDate: string;
  businessEndDateExclusive: string;
  buckets: TrafficCostBucket[];
};

export type TrafficChartSummary = {
  totalAmount: number;
  averageAmount: number;
  maxAmount: number;
  rowsCount: number;
  points: Array<{
    label: string;
    value: number;
    breakdown: Array<{ origin: string; value: number }>;
  }>;
};

const ptBrDayFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
});

const ptBrHourFormatter = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
});

export function buildTrafficFilterWindow(
  rangeId: DashboardRangeId,
  customRange?: CustomDateRange,
  now = new Date(),
): TrafficFilterWindow {
  const todayStart = startOfDay(now);
  const tomorrowStart = addDays(todayStart, 1);

  switch (rangeId) {
    case "today":
      return createWindow({
        rangeId,
        label: "Hoje",
        description: "Custos de trafego e agendamentos do dia atual.",
        granularity: "day",
        start: todayStart,
        end: tomorrowStart,
      });
    case "yesterday": {
      const yesterdayStart = addDays(todayStart, -1);
      return createWindow({
        rangeId,
        label: "Ontem",
        description: "Custos de trafego e agendamentos do dia anterior.",
        granularity: "day",
        start: yesterdayStart,
        end: todayStart,
      });
    }
    case "sevenDays":
      return createWindow({
        rangeId,
        label: "7 Dias",
        description: "Visao diaria dos ultimos 7 dias, incluindo hoje.",
        granularity: "day",
        start: addDays(todayStart, -6),
        end: tomorrowStart,
      });
    case "month":
      return createWindow({
        rangeId,
        label: "Mes",
        description: "Acumulado diario do mes corrente ate o momento.",
        granularity: "day",
        start: new Date(now.getFullYear(), now.getMonth(), 1),
        end: tomorrowStart,
      });
    case "custom":
      return createCustomWindow(customRange, todayStart);
    case "general":
    default:
      return createWindow({
        rangeId: "general",
        label: "Geral",
        description: "Panorama diario dos ultimos 30 dias de custos de trafego.",
        granularity: "day",
        start: addDays(todayStart, -29),
        end: tomorrowStart,
      });
  }
}

export function createDefaultCustomDateRange(now = new Date()): CustomDateRange {
  const todayStart = startOfDay(now);

  return {
    startDate: toDateKey(addDays(todayStart, -6)),
    endDate: toDateKey(todayStart),
  };
}

export function isValidDateKey(value: string | null | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

export function summarizeTrafficCosts(
  rows: TrafficCostRow[],
  window: TrafficFilterWindow,
): TrafficChartSummary {
  const amounts = window.buckets.map(() => 0);
  const bucketBreakdowns = window.buckets.map(() => new Map<string, number>());

  for (const row of rows) {
    const amount = Number(row.amount);

    if (!Number.isFinite(amount)) {
      continue;
    }

    const bucketKey = window.granularity === "day"
      ? parseBusinessDate(row)
      : resolveHourlyBucketKey(row);

    if (!bucketKey) {
      continue;
    }

    for (let index = 0; index < window.buckets.length; index += 1) {
      const bucket = window.buckets[index];

      if (bucket.key === bucketKey) {
        amounts[index] += amount;
        const origin = normalizeOriginLabel(row.origin);
        const currentAmount = bucketBreakdowns[index].get(origin) ?? 0;
        bucketBreakdowns[index].set(origin, currentAmount + amount);
        break;
      }
    }
  }

  const normalizedValues = amounts.map(roundCurrency);
  const totalAmount = roundCurrency(
    normalizedValues.reduce((sum, value) => sum + value, 0),
  );
  const points = window.buckets.map((bucket, index) => ({
    label: bucket.label,
    value: normalizedValues[index],
    breakdown: Array.from(bucketBreakdowns[index].entries())
      .map(([origin, value]) => ({
        origin,
        value: roundCurrency(value),
      }))
      .sort((left, right) => right.value - left.value),
  }));

  return {
    totalAmount,
    averageAmount: points.length > 0
      ? roundCurrency(totalAmount / points.length)
      : 0,
    maxAmount: normalizedValues.length > 0
      ? Math.max(...normalizedValues)
      : 0,
    rowsCount: rows.length,
    points,
  };
}

export function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

export function formatCompactCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

function createWindow({
  rangeId,
  label,
  description,
  granularity,
  start,
  end,
}: {
  rangeId: DashboardRangeId;
  label: string;
  description: string;
  granularity: TrafficGranularity;
  start: Date;
  end: Date;
}): TrafficFilterWindow {
  return {
    rangeId,
    label,
    description,
    granularity,
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    businessStartDate: toDateKey(start),
    businessEndDateExclusive: toDateKey(end),
    buckets: createBuckets(start, end, granularity),
  };
}

function createCustomWindow(
  customRange: CustomDateRange | undefined,
  todayStart: Date,
) {
  const fallback = createDefaultCustomDateRange(todayStart);
  const startDate = isValidDateKey(customRange?.startDate)
    ? customRange.startDate
    : fallback.startDate;
  const endDate = isValidDateKey(customRange?.endDate)
    ? customRange.endDate
    : fallback.endDate;
  const resolvedStartDate = startDate <= endDate ? startDate : endDate;
  const resolvedEndDate = startDate <= endDate ? endDate : startDate;
  const start = new Date(`${resolvedStartDate}T00:00:00.000Z`);
  const end = addDays(new Date(`${resolvedEndDate}T00:00:00.000Z`), 1);

  return createWindow({
    rangeId: "custom",
    label: formatCustomLabel(resolvedStartDate, resolvedEndDate),
    description: "Intervalo personalizado aplicado a trafego e agendamentos.",
    granularity: "day",
    start,
    end,
  });
}

function createBuckets(
  start: Date,
  end: Date,
  granularity: TrafficGranularity,
) {
  const buckets: TrafficCostBucket[] = [];
  let cursor = new Date(start);

  while (cursor < end) {
    const bucketStart = new Date(cursor);
    const bucketEnd = granularity === "hour"
      ? addHours(bucketStart, 1)
      : addDays(bucketStart, 1);

    buckets.push({
      key: granularity === "hour"
        ? formatHourKey(bucketStart)
        : toDateKey(bucketStart),
      label: granularity === "hour"
        ? formatHourLabel(bucketStart)
        : formatDayLabel(bucketStart),
      startIso: bucketStart.toISOString(),
      endIso: bucketEnd.toISOString(),
    });

    cursor = bucketEnd;
  }

  return buckets;
}

function formatDayLabel(value: Date) {
  return ptBrDayFormatter.format(value).replace(".", "").toLowerCase();
}

function formatCustomLabel(startDate: string, endDate: string) {
  if (startDate === endDate) {
    return formatDayLabel(new Date(`${startDate}T00:00:00.000Z`));
  }

  return `${formatDayLabel(new Date(`${startDate}T00:00:00.000Z`))} - ${
    formatDayLabel(new Date(`${endDate}T00:00:00.000Z`))
  }`;
}

function formatHourLabel(value: Date) {
  return ptBrHourFormatter.format(value);
}

function formatHourKey(value: Date) {
  return `${toDateKey(value)}T${String(value.getHours()).padStart(2, "0")}`;
}

function startOfDay(value: Date) {
  const next = new Date(value);
  next.setHours(0, 0, 0, 0);
  return next;
}

function addDays(value: Date, days: number) {
  const next = new Date(value);
  next.setDate(next.getDate() + days);
  return next;
}

function addHours(value: Date, hours: number) {
  const next = new Date(value);
  next.setHours(next.getHours() + hours);
  return next;
}

function roundCurrency(value: number) {
  return Math.round(value * 100) / 100;
}

function toDateKey(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseBusinessDate(row: TrafficCostRow) {
  const explicitBusinessDate = typeof row.business_date === "string"
    ? row.business_date
    : null;

  if (explicitBusinessDate && /^\d{4}-\d{2}-\d{2}$/.test(explicitBusinessDate)) {
    return explicitBusinessDate;
  }

  const occurredAt = typeof row.occurred_at === "string"
    ? row.occurred_at
    : null;

  if (occurredAt && /^\d{4}-\d{2}-\d{2}T/.test(occurredAt)) {
    return occurredAt.slice(0, 10);
  }

  const origin = typeof row.origin === "string" ? row.origin : "";
  const match =
    origin.match(/^facebook:.+:(\d{4}-\d{2}-\d{2})$/) ??
    origin.match(/^facebook:[^:]+:(\d{4}-\d{2}-\d{2}):msg:/);
  return match?.[1] ?? null;
}

function resolveHourlyBucketKey(row: TrafficCostRow) {
  const rawTimestamp = row.occurred_at ?? row.created_at;

  if (!rawTimestamp) {
    return null;
  }

  const timestamp = new Date(rawTimestamp);

  if (Number.isNaN(timestamp.getTime())) {
    return null;
  }

  return formatHourKey(timestamp);
}

function normalizeOriginLabel(origin: string | null) {
  const normalizedOrigin = typeof origin === "string" ? origin.trim() : "";
  return normalizedOrigin.length > 0 ? normalizedOrigin : "Sem origem";
}
