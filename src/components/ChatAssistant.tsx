import { useState, useRef, useEffect } from "react";
import {
  X,
  Send,
  Trash2,
  Brain,
  Sparkles,
  AlertCircle,
  BookOpen,
} from "lucide-react";
import { useChat } from "../hooks/useChat";
import { renderMarkdown } from "../lib/markdown";

interface ChatAssistantProps {
  activeSubject?: string;
  activeTopic?: string;
}

const QUICK_PROMPTS = [
  "Explain this topic simply",
  "Quiz me on my notes",
  "What should I review next?",
  "Summarize my notes",
];

export default function ChatAssistant({
  activeSubject,
  activeTopic,
}: ChatAssistantProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [confirmingClear, setConfirmingClear] = useState(false);
  const { messages, loading, sending, error, sendMessage, clearChat } = useChat();
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  const handleSend = () => {
    if (!input.trim() || sending) return;
    sendMessage(input, activeSubject, activeTopic);
    setInput("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleQuickPrompt = (prompt: string) => {
    setInput(prompt);
    inputRef.current?.focus();
  };

  const contextLabel = activeSubject
    ? activeTopic
      ? `${activeSubject} / ${activeTopic}`
      : activeSubject
    : null;

  return (
    <>
      {/* Floating button */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="chat-fab"
          title="Ask AI Tutor"
        >
          <div className="chat-fab-inner">
            <Sparkles size={22} />
          </div>
        </button>
      )}

      {/* Chat panel */}
      {open && (
        <div className="chat-panel">
          {/* Header */}
          <div className="chat-header">
            <div className="chat-header-info">
              <div className="chat-header-icon">
                <Brain size={18} />
              </div>
              <div>
                <div className="chat-header-title">AI Study Tutor</div>
                <div className="chat-header-sub">
                  {contextLabel ? (
                    <span className="chat-context-badge">
                      <BookOpen size={10} /> {contextLabel}
                    </span>
                  ) : (
                    "Ask about any topic"
                  )}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", gap: "4px" }}>
              <button
                className="btn-ghost"
                onClick={() => {
                  if (!confirmingClear) {
                    setConfirmingClear(true);
                    return;
                  }
                  clearChat();
                  setConfirmingClear(false);
                }}
                onMouseLeave={() => setConfirmingClear(false)}
                style={{ padding: "6px", color: confirmingClear ? "var(--error)" : undefined }}
                title={confirmingClear ? "Click again to confirm" : "Clear conversation"}
              >
                <Trash2 size={16} />
              </button>
              <button
                className="btn-ghost"
                onClick={() => setOpen(false)}
                style={{ padding: "6px" }}
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="chat-messages" ref={scrollRef}>
            {loading && messages.length === 0 && (
              <div className="chat-empty">
                <Brain size={32} style={{ marginBottom: "8px", color: "var(--text-tertiary)" }} />
                <p>Loading conversation...</p>
              </div>
            )}
            {!loading && messages.length === 0 && (
              <div className="chat-empty">
                <div className="chat-welcome-icon">
                  <Sparkles size={28} />
                </div>
                <h3>Hi! I'm your AI study tutor</h3>
                <p>
                  Ask me to explain concepts, quiz you, summarize your notes, or
                  clear any doubts about your topics.
                </p>
                <div className="chat-quick-prompts">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      className="chat-quick-prompt"
                      onClick={() => handleQuickPrompt(prompt)}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={msg.role === "user" ? "chat-msg chat-msg-user" : "chat-msg chat-msg-ai"}
              >
                <div className="chat-msg-avatar">
                  {msg.role === "user" ? (
                    <span style={{ fontSize: "13px", fontWeight: 600 }}>You</span>
                  ) : (
                    <Brain size={14} />
                  )}
                </div>
                <div
                  className="chat-msg-content"
                  dangerouslySetInnerHTML={
                    msg.role === "assistant"
                      ? { __html: renderMarkdown(msg.content) }
                      : undefined
                  }
                >
                  {msg.role === "user" ? msg.content : null}
                </div>
              </div>
            ))}
            {sending && (
              <div className="chat-msg chat-msg-ai">
                <div className="chat-msg-avatar">
                  <Brain size={14} />
                </div>
                <div className="chat-typing">
                  <span className="chat-typing-dot" />
                  <span className="chat-typing-dot" />
                  <span className="chat-typing-dot" />
                </div>
              </div>
            )}
            {error && (
              <div className="chat-error">
                <AlertCircle size={14} />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Input */}
          <div className="chat-input-area">
            <textarea
              ref={inputRef}
              className="chat-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask your tutor anything..."
              rows={1}
              disabled={sending}
            />
            <button
              className="chat-send-btn"
              onClick={handleSend}
              disabled={!input.trim() || sending}
            >
              <Send size={16} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
