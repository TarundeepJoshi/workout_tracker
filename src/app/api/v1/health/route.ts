import { NextResponse } from "next/server";
import { ensureDbReady } from "@/db/bootstrap";
import { getDbMode } from "@/db";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  try {
    await ensureDbReady();
    return NextResponse.json(
      {
        ok: true,
        database: getDbMode(),
        timestamp: new Date().toISOString(),
      },
      { headers: CORS_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Health check failed" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
