import { NextRequest, NextResponse } from "next/server";
import { rawFrame, SourceError } from "@/lib/raw";
import { outputFrame } from "@/lib/results";
import { canonicalResultId } from "@/lib/exhibit-ids";
export const runtime = "nodejs";
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: requested } = await params;
  const id = canonicalResultId(requested);
  const panel = Number(req.nextUrl.searchParams.get("panel") ?? "0");
  if (
    !Number.isSafeInteger(panel) ||
    panel < 0 ||
    panel > 10 ||
    !/^[a-z0-9-]{1,90}$/.test(id)
  )
    return NextResponse.json({ error: "Invalid view." }, { status: 400 });
  try {
    const data = id.startsWith("raw-")
      ? await rawFrame(id.slice(4))
      : await outputFrame(id, panel);
    if (!data)
      return NextResponse.json(
        { error: "This result is unavailable." },
        { status: 404 },
      );
    // Older clients use the requested frame ID to format their table cells.
    if (requested !== id && data.id === id) data.id = requested;
    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "public, max-age=120, s-maxage=900",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof SourceError
            ? e.message
            : "The verified result could not be loaded. Please retry.",
      },
      {
        status: e instanceof SourceError ? e.status : 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
