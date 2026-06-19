import { NextRequest, NextResponse } from "next/server";
import { handleChatMessage } from "@/lib/chat/handle-message";

export async function POST(req: NextRequest) {
  try {
    const { sessionId, customerId, orderId, message } = await req.json();

    if (!sessionId || !customerId || !orderId || !message) {
      return NextResponse.json(
        { error: "sessionId, customerId, orderId, and message are required" },
        { status: 400 }
      );
    }

    const result = await handleChatMessage({ sessionId, customerId, orderId, message });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Agent processing failed" },
      { status: 500 }
    );
  }
}
