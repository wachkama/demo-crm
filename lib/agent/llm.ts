import { ChatGroq } from "@langchain/groq";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";

/** Chat agent LLM via Groq. Voice STT/TTS still uses OpenAI when OPENAI_API_KEY is set. */
export function hasLlmConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

const agentModel = process.env.GROQ_AGENT_MODEL ?? "llama-3.3-70b-versatile";
const fastModel = process.env.GROQ_FAST_MODEL ?? "llama-3.1-8b-instant";

export function createAgentModel(): BaseChatModel {
  return new ChatGroq({ model: agentModel, temperature: 0 });
}

export function createConversationalModel(): BaseChatModel {
  return new ChatGroq({ model: agentModel, temperature: 0.3 });
}

export function createFollowUpModel(): BaseChatModel {
  return new ChatGroq({ model: agentModel, temperature: 0.2 });
}

export function createIntentModel(): BaseChatModel {
  return new ChatGroq({ model: fastModel, temperature: 0 });
}
