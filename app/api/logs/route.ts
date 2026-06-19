import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get("sessionId");

  const logs = await prisma.agentLog.findMany({
    where: sessionId ? { sessionId } : undefined,
    orderBy: [{ sessionId: "asc" }, { step: "asc" }, { timestamp: "asc" }],
    take: 200,
  });

  return NextResponse.json({
    logs: logs.map((l) => ({
      timestamp: l.timestamp.toISOString(),
      step: l.step,
      tool: l.tool,
      input: JSON.parse(l.input),
      output: JSON.parse(l.output),
      status: l.status,
      sessionId: l.sessionId,
    })),
  });
}
