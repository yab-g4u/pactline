export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function retiredResponse() {
  return Response.json(
    {
      error: "This authentication endpoint has been retired in BidBox.",
      status: "retired",
    },
    {
      status: 410,
      headers: {
        "cache-control": "no-store",
      },
    },
  );
}

export function GET() {
  return retiredResponse();
}

export function POST() {
  return retiredResponse();
}
