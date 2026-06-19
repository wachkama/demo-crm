import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { persistAndEmitMessage, setAndEmitStatus } from "@/lib/events/log-bus";

type InterveneAction = "take_over" | "message" | "release";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: sessionId } = await params;
  const { action, message } = (await req.json()) as {
    action: InterveneAction;
    message?: string;
  };

  const session = await prisma.refundSession.findUnique({ where: { id: sessionId } });
  if (!session) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  switch (action) {
    case "take_over": {
      await setAndEmitStatus({ sessionId, status: "human_controlled" });
      await persistAndEmitMessage({
        sessionId,
        role: "system",
        content: "A human support agent has joined the conversation.",
      });
      return NextResponse.json({ ok: true, status: "human_controlled" });
    }
    case "message": {
      const content = message?.trim();
      if (!content) {
        return NextResponse.json({ error: "message is required" }, { status: 400 });
      }
      if (session.status !== "human_controlled") {
        await setAndEmitStatus({ sessionId, status: "human_controlled" });
      }
      const event = await persistAndEmitMessage({ sessionId, role: "agent", content });
      return NextResponse.json({ ok: true, message: event });
    }
    case "release": {
      await setAndEmitStatus({ sessionId, status: "completed" });
      await persistAndEmitMessage({
        sessionId,
        role: "system",
        content: "The human agent has left. The AI assistant has resumed.",
      });
      return NextResponse.json({ ok: true, status: "completed" });
    }
    default:
      return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }
}
