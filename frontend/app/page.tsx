import ChatWidget from "@/components/ChatWidget";

export default function HomePage() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-white to-blue-50 px-6 py-16">
      <div className="max-w-3xl text-center">
        <h1 className="text-4xl font-bold text-slate-900 sm:text-5xl">Banking Virtual Assistant</h1>
        <p className="mt-4 text-lg text-slate-600">
          Jelajahi demo chatbot layanan pelanggan kami yang ditenagai Azure OpenAI dan Pinecone untuk menjawab pertanyaan seputar perbankan.
        </p>
      </div>
      <ChatWidget />
    </main>
  );
}
