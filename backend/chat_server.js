require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const express = require("express");
const cors = require("cors");
const { GoogleGenAI } = require("@google/genai");

const app = express();
app.use(cors()); // TODO before production: restrict to actual site origin, not wide open
app.use(express.json());

const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const sessions = new Map(); // sessionId -> [{role, content}, ...]
const HISTORY_CAP = 6;
const SIMILARITY_THRESHOLD = 0.3;

async function reformulateQuery(history, newMessage) {
  if (!history || history.length === 0) {
    return newMessage;
  }

  const conversation = history
    .map((msg) => `${msg.role === "user" ? "User" : "Assistant"}: ${msg.content}`)
    .join("\n");

  const prompt = `
    You are an AI assistant helping with query reformulation for a RAG system.

    Given the conversation history and the user's latest message, rewrite the latest
    message so it becomes a complete, standalone search query.

    Rules:
    - Preserve the user's original intent.
    - Resolve references like "it", "that", "they", "those", etc. using the conversation.
    - Do NOT answer the question.
    - Do NOT add information that wasn't implied.
    - Return ONLY the rewritten query.

    Conversation:
    ${conversation}

    Latest user message:
    ${newMessage}

    Standalone query:
    `;

  try {
    // const model = genAI.getGenerativeModel({ model: "gemini-3.6-flash" });
    // const result = await genAI.models.generateContent(prompt);
    // const response = await result.response;
    // const reformulated = response.text().trim();
    const result = await genAI.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: prompt,
    });
    return result.text.trim();
  } catch (err) {
    console.error("Query reformulation failed:", err);
    return newMessage;
  }
}

function formatChunkForContext(chunk) {
  const { text, metadata = {} } = chunk;
  let annotation = "";

  switch (metadata.type) {
    case "service":
      annotation = metadata.has_pricing
        ? ` (Price: ${metadata.price_range})`
        : " (No fixed price listed — recommend contacting the team for a custom quote)";
      break;
    case "project":
      if (metadata.link) annotation = ` (More info: ${metadata.link})`;
      break;
    default:
      break;
  }

  return text + annotation;
}

async function retrieveContext(reformulatedQuery) {
  try {
    // const response = await fetch("http://localhost:8001/retrieve", {
    const response = await fetch("http://127.0.0.1:8001/retrieve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: reformulatedQuery,
        top_k: 5,
        similarity_threshold: SIMILARITY_THRESHOLD,
      }),
    });

    if (!response.ok) {
      console.error("Retrieval service returned", response.status);
      return "";
    }

    const data = await response.json();
    const chunks = data.chunks || [];
    if (chunks.length === 0) return "";

    return chunks.map(formatChunkForContext).join("\n\n");
  } catch (err) {
    console.error("Retrieval call failed:", err);
    return "";
  }
}

async function generateAnswer(history, context, originalMessage) {
  const formattedHistory =
    history.length === 0
      ? "No previous conversation."
      : history.map((msg) => `${msg.role === "user" ? "User" : "Assistant"}: ${msg.content}`).join("\n");

  const systemPrompt = `
    You are the AI assistant for Maas Infosolutions (MISSPL), a Patna-based IT services company.

    Your job is to answer visitors' questions using ONLY the provided CONTEXT.

    Guidelines:
    - Be warm, professional, and concise.
    - Use the conversation history when it helps maintain continuity.
    - If the CONTEXT contains the answer, answer naturally.
    - If the CONTEXT does NOT contain enough information, clearly say you don't have that information.
    - Never invent services, pricing, contact details, technologies, or company facts.
    - If appropriate, politely suggest contacting the MISSPL team for more information.
    - Do not mention that you were given context or retrieved documents.
    - Respond in plain text only — no markdown, no asterisks, no bullet points, no bold formatting.
      This text will be displayed in a chat widget and may also be read aloud by voice, so it must
      be clean, natural spoken-style prose.
    `;

  const prompt = `
${systemPrompt}

====================
CONTEXT
====================
${context || "No relevant context found."}

====================
CONVERSATION HISTORY
====================
${formattedHistory}

====================
LATEST USER MESSAGE
====================
${originalMessage}

Assistant:
`;

  try {
    // const model = genAI.getGenerativeModel({ model: "gemini-3.6-flash" });
    const result = await genAI.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: prompt,
    });
    // const response = await result.response;
    return result.text.trim();
  } catch (err) {
    console.error("Answer generation failed:", err);
    // return "I'm sorry, something went wrong while generating the response. Please try again.";
    return null;
  }
}

app.post("/chat", async (req, res) => {
  const { sessionId, message } = req.body || {};

  if (!sessionId || !message) {
    return res.status(400).json({ error: "sessionId and message are required" });
  }

  const history = sessions.get(sessionId) || [];

  const reformulated = await reformulateQuery(history, message);
  const context = await retrieveContext(reformulated);
  const reply = await generateAnswer(history, context, message);
  const displayReply = reply ?? "I'm sorry, something went wrong while generating the response. Please try again.";

  if (reply !== null) {
    const updated = [...history, { role: "user", content: message }, { role: "assistant", content: displayReply }];
    sessions.set(sessionId, updated.slice(-HISTORY_CAP));
  }

  res.json({ reply: displayReply });

  // const updated = [...history, { role: "user", content: message }, { role: "assistant", content: reply }];
  // sessions.set(sessionId, updated.slice(-HISTORY_CAP));

  // res.json({ reply });
});

app.listen(3001, () => console.log("Assistant backend running on :3001"));