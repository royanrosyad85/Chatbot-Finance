# Customer Service Chatbot MVP

Demo proyek end-to-end untuk Virtual Assistant perbankan dengan antarmuka web dan pipeline Retrieval Augmented Generation (RAG) berbasis Azure OpenAI dan Pinecone.

## Arsitektur

- **Frontend**: Next.js + Tailwind CSS untuk widget chatbot ala HappyFox.
- **Backend**: FastAPI yang mengorkestrasi LangChain, Azure OpenAI GPT-4.1, dan Pinecone.
- **Vector Database**: Pinecone untuk penyimpanan embedding FAQ dummy.

## Persyaratan Lingkungan

Buat file `.env` di root dengan variabel berikut:

```env
AZURE_OPENAI_ENDPOINT=<https://your-endpoint.openai.azure.com>
AZURE_OPENAI_API_KEY=<your-azure-openai-key>
AZURE_OPENAI_CHAT_DEPLOYMENT=gpt-4.1
AZURE_OPENAI_EMBEDDING_DEPLOYMENT=text-embedding-3-small
AZURE_OPENAI_API_VERSION=2024-02-01
PINECONE_API_KEY=<your-pinecone-key>
PINECONE_ENVIRONMENT=<pinecone-region>
PINECONE_INDEX=banking-faq-index
PINECONE_NAMESPACE=banking-faq
CONFIDENCE_THRESHOLD=0.75
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

> **Catatan**: `PINECONE_ENVIRONMENT` harus berisi region serverless yang valid (mis. `us-east-1`).

## Menjalankan Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Endpoint utama tersedia di `POST /chat` dan `GET /health` untuk pengecekan kesehatan.

## Menjalankan Frontend

```bash
cd frontend
npm install
npm run dev
```

Aplikasi akan berjalan di `http://localhost:3000` dan otomatis mengarahkan permintaan chat ke backend.

## Dummy FAQ Dataset

Berkas `backend/data/faq.json` berisi 24 entri Q&A seputar layanan perbankan. Saat backend dinyalakan, data ini otomatis di-embedding dan diunggah ke Pinecone (namespace `banking-faq`).

## Docker & Docker Compose

Bangun dan jalankan kedua layanan menggunakan Docker Compose:

```bash
docker-compose up --build
```

- Backend tersedia di `http://localhost:8000`.
- Frontend tersedia di `http://localhost:3000`.

Pastikan file `.env` telah dibuat sebelum menjalankan perintah di atas.

## Struktur Proyek

```
backend/
  data/faq.json
  main.py
  requirements.txt
  Dockerfile
frontend/
  app/
  components/
  package.json
  tailwind.config.ts
  Dockerfile
```

docker-compose.yml
README.md
```

## Pengujian Cepat API

Dengan server backend aktif, lakukan curl berikut:

```bash
curl -X POST http://localhost:8000/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "Bagaimana cara membuka rekening?"}'
```

Jika skor kecocokan di Pinecone rendah, backend akan mengembalikan pesan fallback: `"Saya sarankan menghubungi CS kami untuk bantuan lebih lanjut."`
