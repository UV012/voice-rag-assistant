from fastapi import FastAPI
from pydantic import BaseModel
from sentence_transformers import SentenceTransformer
import chromadb

app = FastAPI()

# Load once at startup
embedding_model = SentenceTransformer("all-MiniLM-L6-v2")

chroma_client = chromadb.PersistentClient(path="../embedding/chroma_db")
collection = chroma_client.get_collection("misspl_knowledge")


class RetrieveRequest(BaseModel):
    query: str
    top_k: int = 5
    similarity_threshold: float = 0.3


@app.post("/retrieve")
def retrieve(req: RetrieveRequest):
    # 1. Create embedding
    query_embedding = embedding_model.encode(
        req.query,
        normalize_embeddings=True
    ).tolist()

    # 2. Search Chroma
    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=req.top_k,
        include=["documents", "metadatas", "distances"]
    )

    documents = results["documents"][0]
    metadatas = results["metadatas"][0]
    distances = results["distances"][0]

    chunks = []

    # 3. Convert cosine distance -> similarity
    for document, metadata, distance in zip(
        documents,
        metadatas,
        distances
    ):
        similarity = 1 - distance

        if similarity >= req.similarity_threshold:
            chunks.append({
                "text": document,
                "metadata": metadata,
                "similarity": round(similarity, 4)
            })

    # 4. Return surviving chunks
    return {
    "chunks": [
        {"text": c["text"], "metadata": c["metadata"]}
        for c in chunks
    ]
    }
