import json
import logging
import os
from pathlib import Path
from typing import List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from langchain.docstore.document import Document
from langchain.prompts import ChatPromptTemplate
from langchain_openai import AzureChatOpenAI, AzureOpenAIEmbeddings
from langchain_pinecone import PineconeVectorStore
from pydantic import BaseModel
from pinecone import Pinecone, ServerlessSpec

logger = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO)

BASE_DIR = Path(__file__).resolve().parent
DATA_PATH = BASE_DIR / "data" / "faq.json"


class ChatRequest(BaseModel):
    message: str
    conversation_id: Optional[str] = None


class ChatResponse(BaseModel):
    answer: str
    sources: List[dict]
    used_fallback: bool = False


def get_env(name: str, default: Optional[str] = None) -> str:
    value = os.getenv(name, default)
    if value is None:
        raise RuntimeError(f"Environment variable '{name}' is required.")
    return value


def load_faq_dataset() -> List[dict]:
    with open(DATA_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def initialize_pinecone() -> tuple[Pinecone, str]:
    api_key = get_env("PINECONE_API_KEY")
    environment = get_env("PINECONE_ENVIRONMENT")
    index_name = os.getenv("PINECONE_INDEX", "banking-faq-index")

    pc = Pinecone(api_key=api_key)

    existing_indexes = {
        getattr(idx, "name", idx)
        for idx in pc.list_indexes()
    }
    if index_name not in existing_indexes:
        logger.info("Creating Pinecone index '%s'", index_name)
        pc.create_index(
            name=index_name,
            dimension=1536,
            metric="cosine",
            spec=ServerlessSpec(cloud="aws", region=environment),
        )
    return pc, index_name


def embed_and_upsert_faq(vector_store: PineconeVectorStore, index_stats: dict) -> None:
    total_vectors = sum(
        namespace.get("vector_count", 0)
        for namespace in index_stats.get("namespaces", {}).values()
    )
    if total_vectors > 0:
        logger.info("Pinecone index already populated with %s vectors", total_vectors)
        return

    faq_entries = load_faq_dataset()
    documents = [
        Document(
            page_content=f"Pertanyaan: {item['question']}\nJawaban: {item['answer']}",
            metadata={"question": item["question"], "answer": item["answer"]},
        )
        for item in faq_entries
    ]

    logger.info("Uploading %s FAQ entries to Pinecone", len(documents))
    vector_store.add_documents(documents)


class RAGPipeline:
    def __init__(self) -> None:
        self.azure_endpoint = get_env("AZURE_OPENAI_ENDPOINT")
        self.azure_api_key = get_env("AZURE_OPENAI_API_KEY")
        self.pinecone_api_key = get_env("PINECONE_API_KEY")
        self.chat_deployment = os.getenv("AZURE_OPENAI_CHAT_DEPLOYMENT", "gpt-4.1")
        self.embedding_deployment = os.getenv(
            "AZURE_OPENAI_EMBEDDING_DEPLOYMENT", "text-embedding-3-small"
        )
        self.confidence_threshold = float(os.getenv("CONFIDENCE_THRESHOLD", "0.75"))
        self.namespace = os.getenv("PINECONE_NAMESPACE", "banking-faq")

        self.embeddings = AzureOpenAIEmbeddings(
            azure_endpoint=self.azure_endpoint,
            api_key=self.azure_api_key,
            azure_deployment=self.embedding_deployment,
            model="text-embedding-3-small",
            api_version=os.getenv("AZURE_OPENAI_API_VERSION", "2024-02-01"),
        )
        self.llm = AzureChatOpenAI(
            azure_endpoint=self.azure_endpoint,
            api_key=self.azure_api_key,
            azure_deployment=self.chat_deployment,
            model="gpt-4.1",
            temperature=0.2,
            api_version=os.getenv("AZURE_OPENAI_API_VERSION", "2024-02-01"),
        )

        pc, index_name = initialize_pinecone()
        self.index = pc.Index(index_name)
        self.vector_store = PineconeVectorStore(
            index_name=index_name,
            embedding=self.embeddings,
            namespace=self.namespace,
            pinecone_api_key=self.pinecone_api_key,
        )

        index_stats = self.index.describe_index_stats()
        embed_and_upsert_faq(self.vector_store, index_stats)

        self.prompt = ChatPromptTemplate.from_messages(
            [
                (
                    "system",
                    "Anda adalah Virtual Assistant bank yang memberikan jawaban ringkas dan akurat berdasarkan konteks. "
                    "Gunakan konteks FAQ untuk menjawab pertanyaan nasabah. Jika informasi tidak tersedia, jujurlah dan sarankan untuk menghubungi layanan pelanggan.",
                ),
                (
                    "human",
                    "Pertanyaan: {question}\n\nKonteks:\n{context}\n\nBerikan jawaban yang jelas dan sopan dalam Bahasa Indonesia.",
                ),
            ]
        )

    def run(self, message: str) -> ChatResponse:
        query_embedding = self.embeddings.embed_query(message)

        results = self.index.query(
            vector=query_embedding,
            top_k=3,
            include_metadata=True,
        )

        matches = results.get("matches", []) if results else []
        if not matches:
            return ChatResponse(
                answer="Saya sarankan menghubungi CS kami untuk bantuan lebih lanjut.",
                sources=[],
                used_fallback=True,
            )

        best_score = matches[0].get("score", 0)
        if best_score < self.confidence_threshold:
            return ChatResponse(
                answer="Saya sarankan menghubungi CS kami untuk bantuan lebih lanjut.",
                sources=[
                    {
                        "question": m["metadata"].get("question"),
                        "score": m.get("score"),
                    }
                    for m in matches
                ],
                used_fallback=True,
            )

        documents = [
            Document(
                page_content=f"Pertanyaan: {match['metadata'].get('question')}\nJawaban: {match['metadata'].get('answer')}",
                metadata=match["metadata"],
            )
            for match in matches
        ]
        context_text = "\n\n".join(doc.page_content for doc in documents)

        formatted_prompt = self.prompt.format_messages(
            question=message,
            context=context_text,
        )
        llm_response = self.llm(formatted_prompt)

        sources = [
            {
                "question": match["metadata"].get("question"),
                "answer": match["metadata"].get("answer"),
                "score": match.get("score"),
            }
            for match in matches
        ]

        return ChatResponse(answer=llm_response.content, sources=sources, used_fallback=False)


app = FastAPI(title="Banking Virtual Assistant API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

pipeline: Optional[RAGPipeline] = None


@app.on_event("startup")
async def startup_event() -> None:
    global pipeline
    try:
        pipeline = RAGPipeline()
    except Exception as exc:  # pragma: no cover - startup failure logging
        logger.exception("Failed to initialize RAG pipeline: %s", exc)
        raise


@app.post("/chat", response_model=ChatResponse)
async def chat_endpoint(request: ChatRequest) -> ChatResponse:
    if pipeline is None:
        raise HTTPException(status_code=503, detail="RAG pipeline unavailable")
    if not request.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    return pipeline.run(request.message)


@app.get("/health")
async def health_check() -> dict:
    return {"status": "ok"}
