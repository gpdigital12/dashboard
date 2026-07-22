import { NextResponse } from "next/server";
import {
  createClient as createSupabaseClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";
import { isValidDateKey } from "@/utils/dashboard-traffic";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDateExclusive = searchParams.get("endDateExclusive");

    if (!isValidDateKey(startDate) || !isValidDateKey(endDateExclusive)) {
      return NextResponse.json(
        { error: "Invalid scheduled order date window." },
        { status: 400 },
      );
    }

    const rangeStart = new Date(`${startDate}T00:00:00.000Z`);
    const rangeEnd = new Date(`${endDateExclusive}T00:00:00.000Z`);
    const windowMs = rangeEnd.getTime() - rangeStart.getTime();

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
    const { count, error: countError } = await queryClient
      .from("orders")
      .select("id", { count: "exact", head: true })
      .gte("scheduled_at", rangeStart.toISOString())
      .lt("scheduled_at", rangeEnd.toISOString());

    if (countError) {
      return NextResponse.json(
        { error: "Unable to load scheduled orders." },
        { status: 500 },
      );
    }

    const totalValue = await fetchOrdersTotalValue(
      queryClient,
      rangeStart.toISOString(),
      rangeEnd.toISOString(),
    );
    const normalizedCount = count ?? 0;
    const roundedTotalValue = roundCurrency(totalValue);
    const averageTicket = normalizedCount > 0
      ? roundCurrency(roundedTotalValue / normalizedCount)
      : 0;

    return NextResponse.json(
      {
        count: normalizedCount,
        totalValue: roundedTotalValue,
        averageTicket,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch {
    return NextResponse.json(
      { error: "Unexpected server error." },
      { status: 500 },
    );
  }
}

type QueryClient = SupabaseClient;

function createQueryClient(sessionClient: Awaited<ReturnType<typeof createClient>>): QueryClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return sessionClient as unknown as QueryClient;
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function roundCurrency(value: number) {
  return Math.round(value * 100) / 100;
}

async function fetchOrdersTotalValue(
  queryClient: QueryClient,
  startIso: string,
  endIso: string,
) {
  const pageSize = 1000;
  let from = 0;
  let totalValue = 0;

  while (true) {
    const { data, error } = await queryClient
      .from("orders")
      .select("total_value")
      .gte("scheduled_at", startIso)
      .lt("scheduled_at", endIso)
      .range(from, from + pageSize - 1);

    if (error) {
      throw error;
    }

    const rows = Array.isArray(data) ? data : [];

    for (const row of rows) {
      const amount = Number(row.total_value);

      if (Number.isFinite(amount)) {
        totalValue += amount;
      }
    }

    if (rows.length < pageSize) {
      break;
    }

    from += pageSize;
  }

  return totalValue;
}
