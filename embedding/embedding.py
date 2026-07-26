from sentence_transformers import SentenceTransformer
import chromadb
import json

def record_to_text(record: dict) -> str:
    """
    Convert one knowledge-base record into a single embeddable string,
    prefixed with its type so the embedding captures what kind of thing it is.
    """
    rtype = record.get("type")

    if rtype == "service":
        # Keys: title, description
        return f"Service — {record.get('title', '')}: {record.get('description', '')}"

    elif rtype == "why_choose_us":
        # Keys: title, description
        return f"Why Choose Us — {record.get('title', '')}: {record.get('description', '')}"

    elif rtype == "about":
        # Keys: section, description
        return f"About — {record.get('section', '')}: {record.get('description', '')}"

    elif rtype == "project":
        # Keys: name, description
        return f"Project — {record.get('project_name', '')} from {record.get('client', '')}: {record.get('description', '')}"

    elif rtype == "testimonial":
        # Keys: author, quote
        return f"Testimonial — {record.get('author', '')}, {record.get('role', '')}: {record.get('quote', '')}"

    else:
        # Fallback: dump the record as JSON string
        return f"Unknown — {json.dumps(record, ensure_ascii=False)}"

def sanitize_metadata(record: dict) -> dict[str, str | int | float | bool]:
    """
    Chroma metadata values must be str, int, float, or bool — never None.
    Replace any None values with a safe placeholder before storing.
    """
    safe_record: dict[str, str | int | float | bool] = {}
    for key, value in record.items():
        if value is None:
            safe_record[key] = ""
        elif isinstance(value, (str, int, float, bool)):
            safe_record[key] = value
        else:
            safe_record[key] = str(value)
    return safe_record

def build_vector_store(records: list[dict], persist_path: str = "./chroma_db"):
    model = SentenceTransformer("all-MiniLM-L6-v2")
    texts = [record_to_text(r) for r in records]
    embeddings = model.encode(texts, normalize_embeddings=True).tolist()

    client = chromadb.PersistentClient(path=persist_path)

    # Start clean each run — otherwise re-running after site content changes
    # either fails on duplicate IDs or leaves stale records mixed with new ones.
    try:
        client.delete_collection(name="misspl_knowledge")
    except Exception:
        pass
    collection = client.create_collection(
        name="misspl_knowledge",
        metadata={"hnsw:space": "cosine"}
    )

    sanitized_records = [sanitize_metadata(r) for r in records]

    collection.add(
        ids=[str(i) for i in range(len(records))],
        embeddings=embeddings,
        documents=texts,
        metadatas=sanitized_records,
    )
    print(f"Indexed {len(records)} records into Chroma.")

if __name__ == "__main__":
    with open("../scraper/knowledge_base.json", encoding="utf-8") as f:
        kb = json.load(f)
    build_vector_store(kb, "./chroma_db")