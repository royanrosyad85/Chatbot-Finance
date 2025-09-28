"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Array<{ question: string; answer?: string; score?: number }>;
  usedFallback?: boolean;
};

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

export function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const toggleWidget = () => setIsOpen((prev) => !prev);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  const chatPlaceholder = useMemo(
    () =>
      isLoading
        ? "Mengirim pertanyaan..."
        : "Tanyakan apa saja tentang layanan bank kami",
    [isLoading]
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = inputValue.trim();
    if (!text) {
      return;
    }

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: "user",
      content: text
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE_URL}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ message: text })
      });

      if (!response.ok) {
        throw new Error("Gagal mendapatkan respons dari server");
      }

      const data = await response.json();
      const assistantMessage: Message = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: data.answer,
        sources: data.sources,
        usedFallback: data.used_fallback ?? data.usedFallback
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      console.error(err);
      setError("Terjadi kesalahan. Silakan coba lagi nanti.");
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: "Maaf, saya mengalami kendala teknis. Coba lagi beberapa saat.",
          usedFallback: true
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const renderSources = (message: Message) => {
    if (!message.sources || message.sources.length === 0) {
      return null;
    }

    return (
      <div className="mt-2 text-xs text-slate-600">
        <p className="font-medium text-slate-500">Referensi FAQ:</p>
        <ul className="mt-1 space-y-1">
          {message.sources.map((source, index) => (
            <li key={`${message.id}-source-${index}`} className="rounded-md bg-slate-100 px-2 py-1">
              <p className="font-medium text-slate-700">{source.question}</p>
              {typeof source.score === "number" && (
                <p className="text-slate-500">Skor keyakinan: {(source.score * 100).toFixed(0)}%</p>
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 text-sm">
      <button
        onClick={toggleWidget}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 shadow-lg transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-300"
        aria-label={isOpen ? "Tutup chat" : "Buka chat"}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-7 w-7 text-white"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M7 8h10M7 12h6m7 9-4-4H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3z"
          />
        </svg>
      </button>

      {isOpen && (
        <div className="mt-4 w-80 max-w-xs rounded-3xl bg-white shadow-2xl ring-1 ring-slate-100">
          <div className="flex items-center justify-between rounded-t-3xl bg-blue-600 px-4 py-3 text-white">
            <div>
              <p className="text-xs uppercase tracking-wide text-blue-100">Virtual Assistant</p>
              <p className="text-sm font-semibold">Siap membantu Anda</p>
            </div>
            <span className="h-3 w-3 rounded-full bg-emerald-400" aria-hidden />
          </div>

          <div className="flex h-96 flex-col">
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
              {messages.length === 0 && (
                <div className="rounded-2xl bg-blue-50 px-3 py-2 text-sm text-blue-700">
                  Halo! Saya Virtual Assistant bank Anda. Silakan ajukan pertanyaan mengenai produk atau layanan kami.
                </div>
              )}

              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-2 shadow-sm ${
                      message.role === "user"
                        ? "bg-slate-200 text-slate-900"
                        : "bg-blue-500 text-white"
                    }`}
                  >
                    <p className="whitespace-pre-line leading-relaxed">{message.content}</p>
                    {message.usedFallback && (
                      <p className="mt-2 text-xs opacity-80">Respon berdasarkan kebijakan standar kami.</p>
                    )}
                    {renderSources(message)}
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            <form onSubmit={handleSubmit} className="border-t border-slate-100 px-3 py-3">
              <div className="flex items-end rounded-2xl bg-slate-100 p-2 focus-within:ring-2 focus-within:ring-blue-400">
                <textarea
                  className="h-16 w-full resize-none rounded-2xl bg-transparent px-2 text-sm text-slate-800 placeholder-slate-500 focus:outline-none"
                  placeholder={chatPlaceholder}
                  value={inputValue}
                  onChange={(event) => setInputValue(event.target.value)}
                  disabled={isLoading}
                  aria-label="Tulis pesan"
                />
                <button
                  type="submit"
                  disabled={isLoading || !inputValue.trim()}
                  className="ml-2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-blue-600 text-white shadow-md transition disabled:cursor-not-allowed disabled:bg-blue-300"
                  aria-label="Kirim pesan"
                >
                  {isLoading ? (
                    <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z"
                      />
                    </svg>
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      className="h-5 w-5"
                    >
                      <path d="M2.94 2.939a.75.75 0 0 1 .82-.167l13.5 5.25a.75.75 0 0 1 0 1.396l-13.5 5.25a.75.75 0 0 1-1.02-.928l2.2-6.6-2.2-6.6a.75.75 0 0 1 .2-.602z" />
                    </svg>
                  )}
                </button>
              </div>
              {error && <p className="mt-2 text-xs text-red-500">{error}</p>}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default ChatWidget;
