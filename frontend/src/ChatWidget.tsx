import { FormEvent, KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";

type ChatRole = "user" | "assistant";

type ChatMessageItem = {
  id: string;
  role: ChatRole;
  content: string;
  toolsUsed?: string[];
  tournamentIds?: number[];
};

type ChatStatusResponse = {
  enabled: boolean;
};

type ChatApiResponse = {
  session_id: string;
  answer: string;
  tools_used: string[];
};

export type ChatOpenTarget = "detail" | "bracket";

type ChatWidgetProps = {
  apiBase: string;
  onOpenTournament: (tournamentId: number, target: ChatOpenTarget) => Promise<void> | void;
};

const MAX_QUESTION_CHARS = 500;
const CHAT_DISABLED_DETAIL = "Chatbot chưa được bật trên máy chủ.";
const SAMPLE_QUESTIONS = [
  "Giải nào đang diễn ra?",
  "Đội vô địch giải trước là đội nào?",
  "Lịch trận tiếp theo sắp tới?",
] as const;

const NON_TOURNAMENT_PREFIX_RE =
  /(?:^|[\s(])(?:hạng|xếp hạng|đồng hạng|top|vòng|trận|slot|bảng|người dùng|user|team|đội)\s*$/i;
const MARKDOWN_LINK_OR_HASH_RE =
  /\[([^\]\n]+)\]\(([^)\s]+)\)|#([1-9]\d{0,7})(?![A-Za-z0-9_-])/g;

function extractValidationError(body: unknown, fallback: string): string {
  if (!body || typeof body !== "object") return fallback;
  const detail = (body as { detail?: unknown }).detail;
  if (typeof detail === "string" && detail.trim()) return detail.trim();
  if (Array.isArray(detail) && detail.length > 0) {
    const joined = detail
      .map((item) =>
        item && typeof item === "object" && "msg" in item
          ? String((item as { msg?: unknown }).msg ?? "Dữ liệu không hợp lệ")
          : "Dữ liệu không hợp lệ"
      )
      .join("; ");
    if (joined.trim()) return joined;
  }
  return fallback;
}

function parseTournamentTargetFromHref(
  href: string
): { tournamentId: number; target: ChatOpenTarget } | null {
  const match = href.match(
    /^(?:#tournaments?[-/]|\/tournaments?\/)([1-9]\d{0,7})(\/bracket)?\/?$/i
  );
  if (!match) return null;
  const tournamentId = Number(match[1]);
  if (!Number.isInteger(tournamentId) || tournamentId <= 0) return null;
  return {
    tournamentId,
    target: match[2] ? "bracket" : "detail",
  };
}

function parseAnswerWithTournamentLinks(
  text: string,
  onOpenTournament: (tournamentId: number, target: ChatOpenTarget) => Promise<void> | void
): { nodes: ReactNode[]; tournamentIds: number[] } {
  const nodes: ReactNode[] = [];
  const seenIds = new Set<number>();
  const tournamentIds: number[] = [];

  const registerId = (id: number) => {
    if (!seenIds.has(id)) {
      seenIds.add(id);
      tournamentIds.push(id);
    }
  };

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(MARKDOWN_LINK_OR_HASH_RE.source, "g");

  while ((match = regex.exec(text)) !== null) {
    const matchIndex = match.index;
    const rawMatch = match[0];

    if (matchIndex > lastIndex) {
      nodes.push(text.slice(lastIndex, matchIndex));
    }

    if (match[1] !== undefined && match[2] !== undefined) {
      const linkText = match[1];
      const href = match[2];
      const parsed = parseTournamentTargetFromHref(href);
      if (parsed) {
        registerId(parsed.tournamentId);
        nodes.push(
          <button
            key={`link-${matchIndex}`}
            type="button"
            className="chat-inline-link"
            data-testid={`chat-inline-tournament-link-${parsed.tournamentId}`}
            onClick={() => void onOpenTournament(parsed.tournamentId, parsed.target)}
          >
            {linkText}
          </button>
        );
      } else {
        nodes.push(linkText);
      }
    } else if (match[3] !== undefined) {
      const beforeText = text.slice(Math.max(0, matchIndex - 24), matchIndex);
      const tid = Number(match[3]);
      if (
        Number.isInteger(tid) &&
        tid > 0 &&
        !NON_TOURNAMENT_PREFIX_RE.test(beforeText)
      ) {
        registerId(tid);
        nodes.push(
          <button
            key={`tid-${matchIndex}`}
            type="button"
            className="chat-inline-link"
            data-testid={`chat-inline-tournament-link-${tid}`}
            title={`Mở chi tiết giải #${tid}`}
            onClick={() => void onOpenTournament(tid, "detail")}
          >
            {rawMatch}
          </button>
        );
      } else {
        nodes.push(rawMatch);
      }
    }

    lastIndex = matchIndex + rawMatch.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return { nodes, tournamentIds };
}

export function ChatWidget({ apiBase, onOpenTournament }: ChatWidgetProps) {
  const [enabled, setEnabled] = useState(false);
  const [statusChecked, setStatusChecked] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [failedQuestion, setFailedQuestion] = useState<string | null>(null);
  const [showQuickMenu, setShowQuickMenu] = useState(false);

  const mountedRef = useRef(true);
  const statusVersionRef = useRef(0);
  const chatVersionRef = useRef(0);
  const submitInFlightRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const nextLocalMsgIdRef = useRef(1);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const quickMenuButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const restoreLauncherFocus = useRef(false);

  const checkChatStatus = async (signal?: AbortSignal): Promise<boolean> => {
    const reqV = ++statusVersionRef.current;
    try {
      const res = await fetch(`${apiBase}/chat/status`, { signal });
      if (!mountedRef.current || statusVersionRef.current !== reqV) return false;
      if (!res.ok) {
        setEnabled(false);
        setStatusChecked(true);
        return false;
      }
      const data = (await res.json()) as Partial<ChatStatusResponse>;
      if (!mountedRef.current || statusVersionRef.current !== reqV) return false;
      const isEnabled = data.enabled === true;
      setEnabled(isEnabled);
      setStatusChecked(true);
      return isEnabled;
    } catch {
      if (!mountedRef.current || statusVersionRef.current !== reqV || signal?.aborted) {
        return false;
      }
      setEnabled(false);
      setStatusChecked(true);
      return false;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    const controller = new AbortController();
    void checkChatStatus(controller.signal);
    return () => {
      mountedRef.current = false;
      statusVersionRef.current += 1;
      chatVersionRef.current += 1;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiBase]);

  useEffect(() => {
    if (!enabled) return;
    if (isOpen) {
      closeButtonRef.current?.focus();
    } else if (restoreLauncherFocus.current) {
      restoreLauncherFocus.current = false;
      launcherRef.current?.focus();
    }
  }, [enabled, isOpen]);

  useEffect(() => {
    if (isOpen) messagesEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [isOpen, messages.length, loading, error]);

  const closeChat = () => {
    restoreLauncherFocus.current = true;
    setShowQuickMenu(false);
    setIsOpen(false);
  };

  const sendQuestion = async (rawText: string, options: { isRetry?: boolean } = {}) => {
    if (!enabled) return;
    if (submitInFlightRef.current || loading) return;

    const trimmed = rawText.trim();
    if (!trimmed) {
      setFormError("Vui lòng nhập câu hỏi trước khi gửi.");
      return;
    }
    if (trimmed.length > MAX_QUESTION_CHARS) {
      setFormError(`Câu hỏi tối đa ${MAX_QUESTION_CHARS} ký tự.`);
      return;
    }

    if (document.activeElement !== inputRef.current) {
      panelRef.current?.focus({ preventScroll: true });
    }

    submitInFlightRef.current = true;
    const reqV = ++chatVersionRef.current;
    setFormError("");
    setError("");
    setFailedQuestion(null);
    setShowQuickMenu(false);
    setLoading(true);

    if (!options.isRetry) {
      const msgId = `u-${nextLocalMsgIdRef.current++}`;
      setMessages((prev) => [...prev, { id: msgId, role: "user", content: trimmed }]);
      setInputValue("");
    }

    const payload: { question: string; session_id?: string } = { question: trimmed };
    if (sessionId) {
      payload.session_id = sessionId;
    }

    try {
      const res = await fetch(`${apiBase}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!mountedRef.current || chatVersionRef.current !== reqV) return;

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const retryAfterRaw = res.headers.get("Retry-After");
        const retryAfter = retryAfterRaw ? Number(retryAfterRaw) : NaN;

        if (res.status === 503) {
          const detail = extractValidationError(
            body,
            "Chatbot hiện tạm thời gián đoạn. Vui lòng thử lại sau."
          );
          if (detail === CHAT_DISABLED_DETAIL) {
            setEnabled(false);
            setIsOpen(false);
            return;
          }
          const stillEnabled = await checkChatStatus();
          if (!mountedRef.current || chatVersionRef.current !== reqV) return;
          if (!stillEnabled) {
            setEnabled(false);
            setIsOpen(false);
            return;
          }
          const waitHint =
            !Number.isNaN(retryAfter) && retryAfter > 0
              ? ` (thử lại sau ${retryAfter} giây)`
              : "";
          setError(`${detail}${waitHint}`);
          setFailedQuestion(trimmed);
          return;
        }

        if (res.status === 429) {
          const detail = extractValidationError(
            body,
            "Bạn hỏi nhanh quá, đợi một chút rồi hỏi tiếp nhé."
          );
          const waitHint =
            !Number.isNaN(retryAfter) && retryAfter > 0
              ? ` Vui lòng chờ khoảng ${retryAfter} giây.`
              : "";
          setError(`${detail}${waitHint}`);
          setFailedQuestion(trimmed);
          return;
        }

        const msg = extractValidationError(
          body,
          "Không thể gửi câu hỏi tới trợ lý AI. Vui lòng thử lại."
        );
        setError(msg);
        setFailedQuestion(trimmed);
        return;
      }

      const data = (await res.json()) as ChatApiResponse;
      if (!mountedRef.current || chatVersionRef.current !== reqV) return;

      if (typeof data.session_id === "string" && data.session_id.trim()) {
        setSessionId(data.session_id);
      }

      const answerText = typeof data.answer === "string" ? data.answer : "";
      const parsed = parseAnswerWithTournamentLinks(answerText, onOpenTournament);
      const botMsgId = `a-${nextLocalMsgIdRef.current++}`;
      setMessages((prev) => [
        ...prev,
        {
          id: botMsgId,
          role: "assistant",
          content: answerText,
          toolsUsed: Array.isArray(data.tools_used) ? data.tools_used : [],
          tournamentIds: parsed.tournamentIds,
        },
      ]);
      setFailedQuestion(null);
    } catch (reason) {
      if (!mountedRef.current || chatVersionRef.current !== reqV) return;
      setError(
        (reason as Error).message ||
          "Không thể kết nối tới dịch vụ trợ lý AI. Vui lòng thử lại."
      );
      setFailedQuestion(trimmed);
    } finally {
      submitInFlightRef.current = false;
      if (mountedRef.current && chatVersionRef.current === reqV) {
        setLoading(false);
      }
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    inputRef.current?.focus({ preventScroll: true });
    void sendQuestion(inputValue);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendQuestion(inputValue);
    }
  };

  const handleResetSession = () => {
    chatVersionRef.current += 1;
    submitInFlightRef.current = false;
    setSessionId(null);
    setMessages([]);
    setInputValue("");
    setLoading(false);
    setError("");
    setFormError("");
    setFailedQuestion(null);
    setShowQuickMenu(false);
  };

  if (!statusChecked || !enabled) {
    return null;
  }

  return (
    <div className="chat-widget-container" data-testid="chat-widget">
      {!isOpen ? (
        <button
          type="button"
          className="chat-fab-btn"
          ref={launcherRef}
          data-testid="chat-toggle-btn"
          aria-expanded={false}
          aria-haspopup="dialog"
          aria-label="Mở trợ lý tra cứu giải đấu"
          onClick={() => setIsOpen(true)}
        >
          <svg
            className="chat-fab-icon"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M12 3C6.95 3 3 6.69 3 11.35c0 2.63 1.29 4.98 3.33 6.5V21l3.08-1.69c.82.23 1.7.36 2.59.36 5.05 0 9-3.69 9-8.32C21 6.69 17.05 3 12 3Z"
              fill="currentColor"
            />
            <path
              d="M7.8 13.3 10.75 9.8l2.15 2.05L16.2 9.4l-2.95 3.6-2.15-2.05-3.3 2.35Z"
              fill="var(--arena-accent)"
            />
          </svg>
          <span className="chat-fab-status-dot" aria-hidden="true" />
        </button>
      ) : (
        <aside
          className="chat-panel"
          ref={panelRef}
          data-testid="chat-panel"
          role="dialog"
          tabIndex={-1}
          aria-label="Trợ lý tra cứu giải đấu Esports"
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.stopPropagation();
            if (showQuickMenu) {
              setShowQuickMenu(false);
              quickMenuButtonRef.current?.focus();
            } else {
              closeChat();
            }
          }}
        >
          <div className="chat-panel-header">
            <div className="chat-panel-title-wrap">
              <strong className="chat-panel-title">Trợ lý Khoga Arena</strong>
            </div>
            <div className="chat-panel-header-actions">
              <button
                type="button"
                className="chat-header-icon-btn"
                data-testid="chat-new-session-btn"
                title="Bắt đầu cuộc trò chuyện mới"
                onClick={handleResetSession}
              >
                Làm mới
              </button>
              <button
                type="button"
                className="chat-header-close-btn"
                ref={closeButtonRef}
                data-testid="chat-close-btn"
                aria-label="Đóng khung chat"
                onClick={closeChat}
              >
                ✕
              </button>
            </div>
          </div>

          <div className="chat-messages" data-testid="chat-messages" role="log" aria-label="Cuộc trò chuyện">
            {messages.length === 0 ? (
              <div className="chat-empty-state" data-testid="chat-empty-state">
                <div className="chat-hero-banner">
                  <div className="chat-hero-avatar-ring">
                    <svg
                      viewBox="0 0 120 120"
                      className="chat-hero-avatar-svg"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="chatBotShirt" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#0284c7" />
                          <stop offset="100%" stopColor="#0369a1" />
                        </linearGradient>
                        <linearGradient id="chatBotHair" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#1e293b" />
                          <stop offset="100%" stopColor="#0f172a" />
                        </linearGradient>
                        <linearGradient id="chatBotVisor" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#38bdf8" />
                          <stop offset="100%" stopColor="#22d3ee" />
                        </linearGradient>
                      </defs>
                      {/* Shoulders / Esports Jersey */}
                      <path
                        d="M22 118c3-23 18-35 38-35s35 12 38 35H22Z"
                        fill="url(#chatBotShirt)"
                      />
                      <path
                        d="M45 84l15 17 15-17"
                        fill="none"
                        stroke="#fbbf24"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path d="M51 83h18v12l-9 9-9-9V83Z" fill="#0f172a" />
                      {/* Neck */}
                      <rect x="52" y="68" width="16" height="17" rx="6" fill="#fed7aa" />
                      {/* Headset Band */}
                      <path
                        d="M28 56c0-20 14-34 32-34s32 14 32 34"
                        fill="none"
                        stroke="#0ea5e9"
                        strokeWidth="7"
                        strokeLinecap="round"
                      />
                      {/* Hair back + Face */}
                      <circle cx="60" cy="48" r="24" fill="url(#chatBotHair)" />
                      <ellipse cx="60" cy="52" rx="19" ry="21" fill="#ffedd5" />
                      {/* Stylish Hair Bangs */}
                      <path
                        d="M40 46c2-15 16-20 28-17 7 2 11 7 12 15-6-5-12-7-20-6-7 1-14 4-20 8Z"
                        fill="url(#chatBotHair)"
                      />
                      {/* Headset Earcups */}
                      <rect
                        x="27"
                        y="45"
                        width="11"
                        height="20"
                        rx="5.5"
                        fill="#0f172a"
                        stroke="#38bdf8"
                        strokeWidth="2.5"
                      />
                      <rect
                        x="82"
                        y="45"
                        width="11"
                        height="20"
                        rx="5.5"
                        fill="#0f172a"
                        stroke="#38bdf8"
                        strokeWidth="2.5"
                      />
                      {/* Glasses + Eyes + Smile */}
                      <rect
                        x="44"
                        y="47"
                        width="13"
                        height="9"
                        rx="3"
                        fill="rgba(56,189,248,0.14)"
                        stroke="#0f172a"
                        strokeWidth="2"
                      />
                      <rect
                        x="63"
                        y="47"
                        width="13"
                        height="9"
                        rx="3"
                        fill="rgba(56,189,248,0.14)"
                        stroke="#0f172a"
                        strokeWidth="2"
                      />
                      <line x1="57" y1="51" x2="63" y2="51" stroke="#0f172a" strokeWidth="2" />
                      <circle cx="50.5" cy="51.5" r="2" fill="#0f172a" />
                      <circle cx="69.5" cy="51.5" r="2" fill="#0f172a" />
                      <path
                        d="M54 63c3.5 3 8.5 3 12 0"
                        fill="none"
                        stroke="#c2410c"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                      {/* Mic Boom */}
                      <path
                        d="M32 61c3 8 11 11 22 11"
                        fill="none"
                        stroke="#94a3b8"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      <circle cx="55" cy="72" r="3" fill="url(#chatBotVisor)" />
                    </svg>
                  </div>
                  <div className="chat-hero-greeting-badge" aria-hidden="true">
                    Xin Chào !
                  </div>
                </div>

                <div className="chat-bubble-row is-assistant">
                  <div className="chat-bubble is-assistant chat-welcome-bubble">
                    Chào bạn, Trợ lý Khoga Arena sẵn sàng hỗ trợ tra cứu thông tin giải
                    đấu công khai. Bạn có thể chọn nhanh gợi ý bên dưới hoặc nhập câu
                    hỏi về lịch thi đấu, nhánh đấu (bracket) và đội tuyển nhé!
                  </div>
                </div>

                <div className="chat-sample-chips">
                  {SAMPLE_QUESTIONS.map((sample, idx) => (
                    <button
                      key={sample}
                      type="button"
                      className="chat-sample-chip"
                      data-testid={`chat-sample-btn-${idx}`}
                      disabled={loading}
                      onClick={() => void sendQuestion(sample)}
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => {
                if (msg.role === "user") {
                  return (
                    <div
                      key={msg.id}
                      className="chat-bubble-row is-user"
                      data-testid={`chat-message-user-${idx}`}
                    >
                      <div className="chat-bubble is-user">{msg.content}</div>
                    </div>
                  );
                }

                const parsed = parseAnswerWithTournamentLinks(
                  msg.content,
                  onOpenTournament
                );
                const tids = msg.tournamentIds ?? parsed.tournamentIds;

                return (
                  <div
                    key={msg.id}
                    className="chat-bubble-row is-assistant"
                    data-testid={`chat-message-assistant-${idx}`}
                  >
                    <div className="chat-bubble is-assistant">
                      <div className="chat-answer-text">{parsed.nodes}</div>
                      {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                        <div className="chat-tools-meta" data-testid="chat-tools-used">
                          <span>Nguồn công khai: {msg.toolsUsed.join(", ")}</span>
                        </div>
                      )}
                      {tids.length > 0 && (
                        <div className="chat-link-actions">
                          {tids.map((tid) => (
                            <div key={tid} className="chat-link-pair">
                              <button
                                type="button"
                                className="chat-action-chip"
                                data-testid={`chat-open-tournament-${tid}`}
                                onClick={() => void onOpenTournament(tid, "detail")}
                              >
                                🏆 Xem giải #{tid}
                              </button>
                              <button
                                type="button"
                                className="chat-action-chip"
                                data-testid={`chat-open-bracket-${tid}`}
                                onClick={() => void onOpenTournament(tid, "bracket")}
                              >
                                🔀 Xem bracket #{tid}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {loading && (
              <div className="chat-bubble-row is-assistant" data-testid="chat-loading">
                <div className="chat-bubble is-assistant is-loading">
                  <span className="spinner" /> Đang tra cứu dữ liệu giải đấu...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {showQuickMenu && (
            <div className="chat-quick-menu" role="menu" aria-label="Câu hỏi gợi ý">
              <div className="chat-quick-menu-title">Gợi ý nhanh (chỉ đọc)</div>
              {SAMPLE_QUESTIONS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  className="chat-quick-menu-item"
                  disabled={loading}
                  onClick={() => {
                    setShowQuickMenu(false);
                    void sendQuestion(sample);
                  }}
                >
                  {sample}
                </button>
              ))}
            </div>
          )}

          {error && (
            <div className="error-banner chat-error-banner" data-testid="chat-error-banner">
              <span>{error}</span>
              {failedQuestion && (
                <button
                  type="button"
                  className="button secondary small"
                  data-testid="chat-retry-btn"
                  disabled={loading}
                  onClick={() => void sendQuestion(failedQuestion, { isRetry: true })}
                >
                  Thử lại
                </button>
              )}
            </div>
          )}

          {formError && (
            <div className="chat-form-error" id="chat-form-error" data-testid="chat-form-error" role="alert">
              {formError}
            </div>
          )}

          <form className="chat-input-form" data-testid="chat-form" onSubmit={handleSubmit}>
            <button
              type="button"
              className="chat-menu-toggle-btn"
              ref={quickMenuButtonRef}
              aria-label="Mở menu câu hỏi gợi ý"
              aria-expanded={showQuickMenu}
              title="Câu hỏi gợi ý"
              onClick={() => setShowQuickMenu((prev) => !prev)}
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M4 6.5h16M4 12h16M4 17.5h16"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
            <textarea
              className="chat-textarea"
              ref={inputRef}
              data-testid="chat-input"
              rows={1}
              maxLength={MAX_QUESTION_CHARS}
              placeholder="Nhập câu hỏi giải đấu..."
              aria-label="Câu hỏi gửi trợ lý giải đấu"
              aria-invalid={Boolean(formError)}
              aria-describedby={formError ? "chat-form-error" : undefined}
              value={inputValue}
              readOnly={loading}
              onKeyDown={handleKeyDown}
              onChange={(e) => {
                setInputValue(e.target.value);
                if (formError) setFormError("");
              }}
            />
            {inputValue.trim().length > 380 && (
              <span className="chat-char-count">
                {inputValue.trim().length}/{MAX_QUESTION_CHARS}
              </span>
            )}
            <button
              type="submit"
              className="chat-send-icon-btn"
              data-testid="chat-send-btn"
              aria-label={loading ? "Đang gửi..." : "Gửi tin nhắn"}
              disabled={loading}
            >
              {loading ? (
                <span className="spinner chat-send-spinner" />
              ) : (
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M21.4 3.2 2.9 10.6c-.9.36-.84 1.65.09 1.92l7.02 2.08 2.13 7.03c.28.93 1.58.98 1.94.07L21.4 3.2Zm-10.2 10.4 5.95-5.95-4.3 7.59-.65 2.18-1.45-4.78-4.77-1.42 5.22 2.38Z"
                    fill="currentColor"
                  />
                </svg>
              )}
            </button>
          </form>
        </aside>
      )}
    </div>
  );
}
