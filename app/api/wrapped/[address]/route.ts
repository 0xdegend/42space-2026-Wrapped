import { NextResponse } from "next/server";
import { getWrapped } from "@/lib/wrapped";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ address: string }> }) {
  const { address } = await ctx.params;
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
    return NextResponse.json({ error: "That is not a wallet address. It should start with 0x and have 42 characters." }, { status: 400 });
  }
  try {
    const data = await getWrapped(address);
    return NextResponse.json(data, { headers: { "cache-control": "private, max-age=300" } });
  } catch {
    return NextResponse.json({ error: "42's data did not answer. Try again in a moment." }, { status: 502 });
  }
}
