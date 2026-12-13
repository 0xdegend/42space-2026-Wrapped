import type { Metadata } from "next";
import { headers } from "next/headers";
import Experience from "@/components/Experience";

// A shared link (/?w=0x…) previews as that wallet's card; the bare site previews as the invitation card.
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const w = (await searchParams).w;
  const wallet = typeof w === "string" && /^0x[0-9a-fA-F]{40}$/.test(w) ? w.toLowerCase() : null;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3400";
  const origin = `${h.get("x-forwarded-proto") ?? (/^(localhost|127\.|\[::1\])/.test(host) ? "http" : "https")}://${host}`;
  const title = wallet ? "My 2026 on 42" : "42 Wrapped 2026";
  const description = "Paste a wallet and see its year on 42: the questions answered, the volume, the Blitz record, the badges and more.";
  const image = { url: `${origin}/card/${wallet ?? "default"}`, width: 1200, height: 630, alt: "42 Wrapped 2026" };
  return {
    title,
    description,
    openGraph: { title, description, type: "website", url: wallet ? `${origin}/?w=${wallet}` : origin, siteName: "42 Wrapped", images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default function Page() {
  return <Experience />;
}
