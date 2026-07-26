# MISSPL AI Assistant

A voice-and-text AI assistant built from scratch for **Maas Infosolutions Pvt. Ltd. (MISSPL)** — a Patna-based IT services company. The assistant welcomes website visitors, answers questions about the company's services and pricing, and can be used entirely by voice for a hands-free experience.

Built end-to-end as a real client project: web scraping, a custom RAG pipeline, LLM integration, and a self-contained embeddable widget with speech-to-text and text-to-speech.

---

## What it does

- Greets visitors with a welcome message when they open the chat widget
- Answers questions about MISSPL's services, pricing, past projects, and testimonials — grounded only in real scraped site content, with no hallucinated services or prices
- Understands follow-up questions in context (e.g. "what's the price?" after asking about a specific service)
- Supports three interaction modes:
  - **Text only** — type and read, like a standard chat widget
  - **Manual voice** — click the mic to speak a question, click the speaker icon on any reply to hear it
  - **Hands-free voice mode** — a single toggle that automatically listens, answers, and speaks in a continuous loop, while still showing the full conversation as text

---

## Architecture

```
Website content (scraped)
        │
        ▼
  Structured JSON knowledge base
        │
        ▼
  Sentence-transformer embeddings ──► ChromaDB (vector store)
                                           │
                                           ▼
Visitor question ──► Query reformulation ──► Retrieval ──► Gemini (grounded answer)
   (widget)              (Gemini)          (FastAPI)         (Node/Express)
        ▲                                                         │
        └─────────────────────── reply (text + speech) ◄──────────┘
```

**Pipeline stages:**

1. **Scraper** (`scraper/`) — Python + BeautifulSoup extracts services, pricing, about info, projects, and testimonials directly from the live site, reconciling data split across multiple pages into one clean, typed dataset.
2. **Embedding** (`embedding/`) — converts each record into a vector using `sentence-transformers`, stored in a local **ChromaDB** collection.
3. **Retrieval service** (`retrieval_service/`) — a FastAPI microservice that embeds incoming queries and returns the most relevant, similarity-ranked chunks.
4. **Chat backend** (`backend/`) — a Node/Express server that:
   - reformulates follow-up questions into standalone queries using Gemini, so context carries across turns
   - retrieves grounded context from the retrieval service
   - generates a natural, hallucination-controlled answer with Gemini
   - maintains short-term conversation memory per visitor session
5. **Widget** (`public/`) — a dependency-free, embeddable JavaScript widget (single `<script>` tag) with a floating chat button, text chat, and full Web Speech API integration for voice in/out.

---

## Tech stack

| Layer | Technology |
|---|---|
| Scraping | Python, `requests`, `BeautifulSoup` |
| Embeddings | `sentence-transformers` (`all-MiniLM-L6-v2`) |
| Vector store | ChromaDB |
| Retrieval API | FastAPI |
| Chat backend | Node.js, Express, Google Gemini API (`@google/genai`) |
| Frontend widget | Vanilla JavaScript, Web Speech API (`SpeechRecognition` + `SpeechSynthesis`) |

No paid services required to run the demo — everything used here is free-tier.

---

## Project structure

```
scrape/
├── scraper/                # Site scraping → knowledge_base.json
├── embedding/               # Embedding generation → ChromaDB
├── retrieval_service/       # FastAPI retrieval microservice
├── backend/                 # Express chat API (reformulation + generation + memory)
├── public/                  # Embeddable widget (served standalone for testing)
└── .env                     # API keys (not committed)
```

---

## Running it locally

**1. Install dependencies**

```bash
# Python (inside a virtual environment)
pip install requests beautifulsoup4 sentence-transformers chromadb fastapi "uvicorn[standard]"

# Node
npm install express cors @google/genai dotenv
```

**2. Build the knowledge base**

```bash
cd scraper && python scrape_misspl.py
cd ../embedding && python embedding.py
```

**3. Start the services** (each in its own terminal)

```bash
# Retrieval service
cd retrieval_service && uvicorn retrieval_service:app --port 8001

# Chat backend
cd backend && node chat_server.js
```

**4. Serve the widget for testing**

```bash
cd public && python -m http.server 5500
```

Open `http://localhost:5500/test_page.html` in a browser.

**5. Add your API key**

Create a `.env` file at the project root:
```
GEMINI_API_KEY=your_key_here
```

---

## Notable engineering details

- **Hallucination control** — the assistant answers only from retrieved, real site content, and explicitly says so (with an offer to contact the team) when a question falls outside what's known, rather than inventing services or prices.
- **Conversational memory with query reformulation** — follow-up questions are rewritten into standalone queries before retrieval, so "what's the price?" correctly resolves to whichever service was just discussed.
- **Voice state machine** — the hands-free voice loop is built to avoid the assistant "hearing itself": listening never starts until speech synthesis has fully finished, and speaking can be interrupted cleanly by the visitor at any time.
- **Data reconciliation** — service names, descriptions, and pricing are scattered across two different pages of the live site with inconsistent naming; the scraper normalizes and merges them into one consistent dataset rather than treating either page as a single source of truth.

---

## Known limitations (by design, for this demo stage)

- Uses free-tier Gemini models — daily request quotas apply
- Session memory is in-process (resets on server restart); a production deployment would use persistent storage (e.g. Redis)
- Knowledge base requires a manual re-scrape + re-embed when site content changes
- Model/provider choice for production is intentionally left open — this demo is built to make that decision easy to swap in later

---

## Author

Built by **Utkarsh Vaibhav** as a full end-to-end AI engineering project — from data extraction through RAG architecture to a production-style voice interface — as part of hands-on AI engineering practice.