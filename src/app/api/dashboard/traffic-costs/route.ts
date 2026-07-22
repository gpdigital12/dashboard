import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";

export const dynamic = "force-dynamic";

type TrafficCostRow = {
  id: string;
  amount: number | string;
  occurred_at: string | null;
  created_at: string | null;
  origin: string | null;
  category: string | null;
  business_date?: string | null;
};

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const trafficStartDate = searchParams.get("trafficStartDate");
    const trafficEndDateExclusive = searchParams.get("trafficEndDateExclusive");

    if (!isValidDateKey(trafficStartDate) || !isValidDateKey(trafficEndDateExclusive)) {
      return NextResponse.json(
        { error: "Invalid traffic date window." },
        { status: 400 },
      );
    }

    const startDate = new Date(`${trafficStartDate}T00:00:00.000Z`);
    const endDate = new Date(`${trafficEndDateExclusive}T00:00:00.000Z`);
    const lookbackStartDate = new Date(startDate);
    lookbackStartDate.setDate(lookbackStartDate.getDate() - 2);
    const lookaheadEndDate = new Date(endDate);
    lookaheadEndDate.setDate(lookaheadEndDate.getDate() + 2);
    const windowMs = endDate.getTime() - startDate.getTime();

    if (windowMs <= 0 || windowMs > 93 * 24 * 60 * 60 * 1000) {
      return NextResponse.json(
        { error: "Unsupported date window." },
        { status: 400 },
      );
    }

    const supabase = await createClient();
    const { data: claims, error: claimsError } = await supabase.auth.getClaims();

    if (claimsError || !claims?.claims) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const queryClient = createQueryClient(supabase);
    const { data, error } = await queryClient
      .from("operation_costs")
      .select("id, amount, occurred_at:ocurred_at, created_at, origin, category")
      .eq("category", "traffic")
      .gte("ocurred_at", lookbackStartDate.toISOString())
      .lt("ocurred_at", lookaheadEndDate.toISOString())
      .order("ocurred_at", { ascending: true })
      .limit(5000);

    if (error) {
      return NextResponse.json(
        { error: "Unable to load traffic costs." },
        { status: 500 },
      );
    }

    const filteredRows = ((data ?? []) as TrafficCostRow[])
      .map((row) => ({
        ...row,
        business_date: parseBusinessDate(row),
      }))
      .filter((row) => (
        row.business_date &&
        row.business_date >= trafficStartDate &&
        row.business_date < trafficEndDateExclusive
      ));

    return NextResponse.json({ rows: filteredRows }, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Unexpected server error." },
      { status: 500 },
    );
  }
}

function createQueryClient(sessionClient: Awaited<ReturnType<typeof createClient>>) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return sessionClient;
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function isValidDateKey(value: string | null): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

function parseBusinessDate(row: TrafficCostRow) {
  const occurredAt = typeof row.occurred_at === "string" ? row.occurred_at : null;

  if (occurredAt) {
    return occurredAt.slice(0, 10);
  }

  const origin = row.origin;

  if (!origin) {
    return null;
  }

  const match =
    origin.match(/^facebook:.+:(\d{4}-\d{2}-\d{2})$/) ??
    origin.match(/^facebook:[^:]+:(\d{4}-\d{2}-\d{2}):msg:/);
  return match?.[1] ?? null;
}
