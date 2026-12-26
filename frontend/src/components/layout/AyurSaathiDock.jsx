import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Sparkles, X, Bookmark, ExternalLink, Plus, History, ArrowLeft, Trash2 } from 'lucide-react';
import gsap from 'gsap';
import { useAuth } from '../../context/AuthContext';
import { ayursaathiApi } from '../../api/endpoints';
import BotpressWebchat from '../botpress/BotpressWebchat';

const HISTORY_STORAGE_KEY = 'seekayurveda_ayursathi_history';

function getHistoryStorageKey(userId) {
  return userId ? `${HISTORY_STORAGE_KEY}_${userId}` : HISTORY_STORAGE_KEY;
}

function normalizeHistoryItem(item) {
  if (!item) return null;
  const messages = Array.isArray(item.messages) && item.messages.length > 0
    ? item.messages.filter((m) => m && typeof m.text === 'string' && m.text.trim())
    : item.text
      ? [{ role: 'user', text: String(item.text).trim(), at: item.at || new Date().toISOString() }]
      : [];
  if (messages.length === 0) return null;
  const firstUser = messages.find((m) => m.role === 'user')?.text || item.text || messages[0].text;
  return {
    id: String(item.id || Date.now()),
    text: String(firstUser).trim(),
    at: item.at || new Date().toISOString(),
    messages,
  };
}

function readChatHistory(storageKey = HISTORY_STORAGE_KEY) {
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeHistoryItem).filter(Boolean);
  } catch {
    return [];
  }
}

function writeChatHistory(items, storageKey = HISTORY_STORAGE_KEY) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(items.slice(0, 30)));
  } catch {
    // ignore quota errors
  }
}

function saveChatHistoryItem(text, sessionId = null, storageKey = HISTORY_STORAGE_KEY) {
  const clean = String(text || '').trim();
  if (!clean) return readChatHistory(storageKey);
  const existing = readChatHistory(storageKey);
  const targetId = sessionId || `${Date.now()}`;
  const found = existing.find((item) => item.id === targetId);
  const now = new Date().toISOString();

  let next;
  if (found) {
    const alreadyLast =
      found.messages.length > 0 &&
      found.messages[found.messages.length - 1].role === 'user' &&
      found.messages[found.messages.length - 1].text === clean;
    const updatedMessages = alreadyLast
      ? found.messages
      : [...found.messages, { role: 'user', text: clean, at: now }];
    const updated = { ...found, text: found.text || clean, at: now, messages: updatedMessages };
    next = [updated, ...existing.filter((item) => item.id !== targetId)].slice(0, 30);
  } else {
    const prev = existing.filter((item) => item?.text?.toLowerCase() !== clean.toLowerCase());
    next = [
      { id: targetId, text: clean, at: now, messages: [{ role: 'user', text: clean, at: now }] },
      ...prev,
    ].slice(0, 30);
  }

  writeChatHistory(next, storageKey);
  return next;
}

function upsertThreadMessages(sessionId, messages, storageKey = HISTORY_STORAGE_KEY) {
  if (!sessionId || !Array.isArray(messages) || messages.length === 0) {
    return readChatHistory(storageKey);
  }
  const hasUserMsg = messages.some((m) => m.role === 'user' && m.text?.trim());
  if (!hasUserMsg) return readChatHistory(storageKey);

  const now = new Date().toISOString();
  const title = messages.find((m) => m.role === 'user')?.text?.trim() || messages[0].text.trim();
  const existing = readChatHistory(storageKey);
  const normalized = messages.map((m) => ({
    role: m.role === 'user' ? 'user' : 'assistant',
    text: String(m.text || '').trim(),
    at: m.at || now,
  }));
  const updated = { id: sessionId, text: title, at: now, messages: normalized };
  const next = [updated, ...existing.filter((item) => item.id !== sessionId)].slice(0, 30);
  writeChatHistory(next, storageKey);
  return next;
}

function formatTimeAgo(iso) {
  try {
    const diffMin = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}

export default function AyurSaathiDock() {
  const { isAuthenticated, doshaLabel, user } = useAuth();
  const location = useLocation();
  const historyKey = getHistoryStorageKey(isAuthenticated ? user?.id || user?._id || user?.email : null);
  const [open, setOpen] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const sessionIdRef = useRef(`${Date.now()}`);
  const [chatHistory, setChatHistory] = useState(() => readChatHistory(historyKey));
  const [contextData, setContextData] = useState(null);
  const [contextLoading, setContextLoading] = useState(false);
  const [contextError, setContextError] = useState(null);
  const panelRef = useRef(null);

  useEffect(() => {
    setChatHistory(readChatHistory(historyKey));
  }, [historyKey]);

  // Hide floating dock on the dedicated /ayursaathi page (which embeds the panel directly)
  const hiddenOnPage = location.pathname === '/ayursaathi';

  const fetchContext = useCallback(async () => {
    if (!isAuthenticated) {
      setContextData(null);
      setContextError(null);
      return;
    }
    setContextLoading(true);
    setContextError(null);
    try {
      const res = await ayursaathiApi.context();
      setContextData(res.data);
    } catch (err) {
      setContextError(err.message || 'Unable to sync context');
    } finally {
      setContextLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (open && isAuthenticated && !contextData) {
      fetchContext();
    }
  }, [open, isAuthenticated, contextData, fetchContext]);

  // Animate drawer entry with GSAP
  useEffect(() => {
    if (open && panelRef.current) {
      gsap.fromTo(
        panelRef.current,
        { opacity: 0, y: 12, scale: 0.98 },
        { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: 'power2.out' }
      );
    }
  }, [open]);

  // Keyboard shortcut: Cmd+K / Ctrl+K
  useEffect(() => {
    if (hiddenOnPage) return undefined;
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hiddenOnPage, open]);

  const handleNewChat = useCallback(() => {
    setShowHistory(false);
    setActiveThreadId(null);
    setHasInteracted(false);
    sessionIdRef.current = `${Date.now()}`;
    try {
      window.botpress?.restartConversation?.();
    } catch {
      // ignore if Botpress isn't ready yet
    }
    if (isAuthenticated) fetchContext();
  }, [isAuthenticated, fetchContext]);

  const handleBotpressMessages = useCallback(
    (messages) => {
      if (!Array.isArray(messages) || messages.length === 0) return;
      setChatHistory(upsertThreadMessages(sessionIdRef.current, messages, historyKey));
    },
    [historyKey]
  );

  // Capture user-typed messages sent inside Botpress's composer into local history
  useEffect(() => {
    if (!open) return undefined;
    const captureInput = () => {
      const root = document.getElementById('bp-embedded-webchat');
      const findInput = (node) => {
        if (!node) return null;
        if (node.querySelector) {
          const hit = node.querySelector('textarea, input[type="text"]');
          if (hit) return hit;
        }
        const els = node.querySelectorAll ? node.querySelectorAll('*') : [];
        for (const el of els) {
          if (el.shadowRoot) {
            const inner = findInput(el.shadowRoot);
            if (inner) return inner;
          }
        }
        return null;
      };
      const input = findInput(root);
      if (input && input.value && input.value.trim()) {
        setChatHistory(saveChatHistoryItem(input.value, sessionIdRef.current, historyKey));
      }
    };

    const onKey = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        captureInput();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, historyKey]);

  const handleToggleHistory = useCallback(() => {
    setChatHistory(readChatHistory(historyKey));
    setActiveThreadId(null);
    setShowHistory((prev) => !prev);
  }, [historyKey]);

  const handleClearHistory = useCallback(() => {
    try {
      localStorage.removeItem(historyKey);
    } catch {
      // ignore
    }
    setActiveThreadId(null);
    setChatHistory([]);
  }, [historyKey]);

  const handleStarterPrompt = useCallback(
    (prompt) => {
      setShowHistory(false);
      setActiveThreadId(null);
      setHasInteracted(true);
      setChatHistory(saveChatHistoryItem(prompt, sessionIdRef.current, historyKey));
    const trySend = () => {
      try {
        if (typeof window.botpress?.sendMessage === 'function') {
          window.botpress.sendMessage(prompt);
          return true;
        }
        if (typeof window.botpress?.sendEvent === 'function') {
          window.botpress.sendEvent({ type: 'text', text: prompt });
          return true;
        }
      } catch {
        // fallback to DOM composer input inside Shadow DOM
      }
      const root = document.getElementById('bp-embedded-webchat');
      const findInShadow = (node, selector) => {
        if (!node) return null;
        if (node.querySelector) {
          const hit = node.querySelector(selector);
          if (hit) return hit;
        }
        const els = node.querySelectorAll ? node.querySelectorAll('*') : [];
        for (const el of els) {
          if (el.shadowRoot) {
            const inner = findInShadow(el.shadowRoot, selector);
            if (inner) return inner;
          }
        }
        return null;
      };
      const input = findInShadow(root, 'textarea, input[type="text"]');
      if (input) {
        const setter =
          Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set ||
          Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
        if (setter) setter.call(input, prompt);
        else input.value = prompt;
        input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        input.focus();
        const sendBtn = findInShadow(root, 'button[aria-label*="Send" i], .bpComposerSendButton');
        if (sendBtn && !sendBtn.disabled) {
          sendBtn.click();
        } else {
          input.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, composed: true })
          );
        }
        return true;
      }
      return false;
    };

    if (!trySend()) {
      window.setTimeout(trySend, 250);
    }
  }, [historyKey]);

  if (hiddenOnPage) return null;

  const activeDosha =
    contextData?.dosha || contextData?.dosha_profile?.primary || doshaLabel || null;
  const allergiesList = contextData?.allergies || contextData?.health_profile?.allergies || [];
  const recentScansCount =
    contextData?.recent_scans_count ??
    (Array.isArray(contextData?.recent_scans) ? contextData.recent_scans.length : null);
  const firstName = isAuthenticated
    ? user?.full_name?.trim()?.split(/\s+/)[0] || user?.email?.split('@')[0] || ''
    : '';

  return (
    <div
      className={`fixed bottom-3 right-3 sm:bottom-5 sm:right-5 flex flex-col items-end gap-2.5 ${
        open ? 'z-50' : 'z-40'
      }`}
    >
      {open && (
        <aside
          ref={panelRef}
          aria-label="AyurSaathi Assistant Drawer"
          className="w-[calc(100vw-1.5rem)] sm:w-[24.5rem] max-h-[calc(100dvh-5.5rem)] bg-[#FCFBF7]/95 dark:bg-[#142F25]/95 backdrop-blur-xl border border-[#D4DFD7] dark:border-[#6EE7B7]/20 rounded-2xl overflow-hidden flex flex-col shadow-[0_22px_56px_-20px_rgba(14,36,28,0.36)] dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.7)]"
        >
          {/* Dedicated AyurSaathi Navbar (always crisp in Light & Dark modes) */}
          <header className="px-4 py-2.5 bg-[#14533B] dark:bg-[#16543D] border-b border-white/15 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-full bg-white/15 backdrop-blur-md border border-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_4px_12px_-4px_rgba(0,0,0,0.32)] p-0.5 flex items-center justify-center shrink-0">
                <img
                  src="/ayursaathi-logo.png"
                  alt="AyurSaathi logo"
                  draggable={false}
                  className="w-full h-full object-contain select-none"
                />
              </span>
              <span className="font-title text-[15px] font-semibold tracking-[-0.01em] text-[#FBF6D8] truncate">
                AyurSaathi
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleToggleHistory}
                title={showHistory ? 'Back to chat' : 'View all chats'}
                aria-label={showHistory ? 'Back to chat' : 'View all chats'}
                className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors ${
                  showHistory
                    ? 'bg-white/25 text-white'
                    : 'bg-white/12 text-[#FBF6D8] hover:bg-white/22'
                }`}
              >
                {showHistory ? (
                  <ArrowLeft className="w-4 h-4" strokeWidth={2.1} />
                ) : (
                  <History className="w-4 h-4" strokeWidth={2} />
                )}
              </button>
              <button
                type="button"
                onClick={handleNewChat}
                title="Start new conversation"
                aria-label="Start new conversation"
                className="w-8 h-8 rounded-full inline-flex items-center justify-center bg-white/12 text-[#FBF6D8] hover:bg-white/22 transition-colors"
              >
                <Plus className="w-4 h-4" strokeWidth={2.1} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Close AyurSaathi"
                aria-label="Close AyurSaathi"
                className="w-8 h-8 rounded-full inline-flex items-center justify-center bg-white/12 text-[#FBF6D8] hover:bg-white/22 transition-colors"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>
          </header>

          {/* Embedded Botpress Chat Window (flush edge-to-edge below navbar, Gemini-style greeting) */}
          <div
            className="relative p-0 flex-1 min-h-0 overflow-hidden"
            onPointerDown={() => {
              if (!hasInteracted) setHasInteracted(true);
            }}
          >
            <BotpressWebchat
              userContext={contextData}
              compact
              onMessagesChange={handleBotpressMessages}
            />

            {/* Chat History Panel (full saved conversation threads + exact same UI) */}
            {showHistory && (() => {
              const activeThread = activeThreadId
                ? chatHistory.find((item) => item.id === activeThreadId)
                : null;

              if (activeThread) {
                return (
                  <div className="absolute inset-0 z-20 bg-[#F4F8F5] dark:bg-[#142F25] flex flex-col">
                    <div className="px-3 py-2 border-b border-[#D4DFD7] dark:border-[#6EE7B7]/20 flex items-center justify-between gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveThreadId(null)}
                        className="inline-flex items-center gap-1.5 text-[12px] font-label font-medium text-primary hover:underline shrink-0"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Chats</span>
                      </button>
                      <span className="font-mono text-[10.5px] text-on-surface-muted truncate">
                        {formatTimeAgo(activeThread.at)}
                      </span>
                    </div>

                    <div className="flex-1 overflow-y-auto no-scrollbar p-3 flex flex-col gap-2.5">
                      {activeThread.messages.map((msg, idx) => (
                        <div
                          key={`${activeThread.id}-${idx}`}
                          className={`flex items-end gap-2 ${
                            msg.role === 'user' ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          {msg.role !== 'user' && (
                            <span className="ayursaathi-logo-glass w-6 h-6 p-0.5 flex items-center justify-center shrink-0">
                              <img
                                src="/ayursaathi-logo.png"
                                alt=""
                                draggable={false}
                                className="w-full h-full object-contain select-none"
                              />
                            </span>
                          )}
                          <div
                            className={`max-w-[82%] px-3 py-2 rounded-2xl font-body text-[12.5px] leading-relaxed whitespace-pre-wrap break-words ${
                              msg.role === 'user'
                                ? 'bg-[#14533B] text-[#FBF6D8] rounded-br-sm'
                                : 'bg-white dark:bg-[#1B3E31] text-on-surface border border-[#D4DFD7] dark:border-[#6EE7B7]/20 rounded-bl-sm'
                            }`}
                          >
                            {msg.text}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="px-3 py-2 border-t border-[#D4DFD7] dark:border-[#6EE7B7]/20 bg-white/70 dark:bg-[#11271F]/80 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStarterPrompt(activeThread.text)}
                        className="w-full py-1.5 px-3 rounded-full bg-[#14533B] hover:bg-[#114431] text-[#FBF6D8] font-label text-[12px] font-medium transition-colors"
                      >
                        Ask again in live chat
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div className="absolute inset-0 z-20 bg-[#F4F8F5] dark:bg-[#142F25] flex flex-col">
                  <div className="px-4 py-2.5 border-b border-[#D4DFD7] dark:border-[#6EE7B7]/20 flex items-center justify-between gap-2">
                    <span className="font-title text-[13px] font-semibold text-on-surface">
                      Recent Chats ({chatHistory.length})
                    </span>
                    {chatHistory.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearHistory}
                        className="inline-flex items-center gap-1 text-[11.5px] font-label text-on-surface-muted hover:text-risk transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear</span>
                      </button>
                    )}
                  </div>

                  <div className="flex-1 overflow-y-auto no-scrollbar p-3 flex flex-col gap-2">
                    {chatHistory.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center px-6 gap-2 text-on-surface-muted">
                        <History className="w-6 h-6 opacity-60" />
                        <p className="font-body text-[13px]">
                          No chats yet — ask a question to see your history here.
                        </p>
                      </div>
                    ) : (
                      chatHistory.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveThreadId(item.id)}
                          className="w-full text-left px-3.5 py-2.5 rounded-xl bg-white/90 hover:bg-white dark:bg-[#1B3E31] dark:hover:bg-[#214B3C] border border-[#D4DFD7] dark:border-[#6EE7B7]/20 transition-colors flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex flex-col gap-0.5">
                            <span className="font-body text-[13px] text-on-surface truncate">
                              {item.text}
                            </span>
                            <span className="font-mono text-[10px] text-on-surface-muted">
                              {item.messages.length} {item.messages.length === 1 ? 'message' : 'messages'}
                            </span>
                          </div>
                          <span className="font-mono text-[10.5px] text-on-surface-muted whitespace-nowrap shrink-0">
                            {formatTimeAgo(item.at)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Gemini-style welcome screen — clear margin above Botpress composer on all screens */}
            <div
              aria-hidden={hasInteracted}
              onPointerDown={(e) => e.stopPropagation()}
              className={`absolute inset-x-0 top-0 bottom-[106px] sm:bottom-[98px] z-10 px-4 py-4 bg-[#F4F8F5] dark:bg-[#142F25] flex flex-col items-center justify-center text-center gap-3.5 overflow-y-auto no-scrollbar transition-opacity duration-300 ${
                hasInteracted ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
            >
              <div className="flex flex-col items-center gap-2.5">
                <span className="ayursaathi-logo-glass w-16 h-16 p-2 flex items-center justify-center shrink-0">
                  <img
                    src="/ayursaathi-logo.png"
                    alt="AyurSaathi logo"
                    draggable={false}
                    className="w-full h-full object-contain select-none"
                  />
                </span>
                <p
                  className="dark:hidden font-headline text-[26px] sm:text-[28px] font-medium leading-tight tracking-[-0.02em] bg-clip-text text-transparent"
                  style={{
                    backgroundImage:
                      'linear-gradient(110deg, #14533B 0%, #2D8A68 50%, #B8863A 100%)',
                  }}
                >
                  {firstName ? `Namaste, ${firstName}` : 'Namaste'}
                </p>
                <p
                  className="hidden dark:block font-headline text-[26px] sm:text-[28px] font-medium leading-tight tracking-[-0.02em] bg-clip-text text-transparent"
                  style={{
                    backgroundImage:
                      'linear-gradient(110deg, #6EE7B7 0%, #A7F3D0 52%, #E8C882 100%)',
                  }}
                >
                  {firstName ? `Namaste, ${firstName}` : 'Namaste'}
                </p>
                <p className="font-body text-[14px] text-on-surface-muted dark:text-[#B7E4D1]/85">
                  Where should we start?
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 max-w-[340px] w-full px-1">
                {[
                  'Check herb safety',
                  'Match my Dosha',
                  'Seasonal diet tips',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleStarterPrompt(prompt);
                    }}
                    className="px-3 py-1.5 rounded-full text-[12px] font-label font-medium bg-white/90 hover:bg-white text-[#14533B] border border-[#D4DFD7] dark:bg-[#1B3E31] dark:hover:bg-[#214B3C] dark:text-[#ECFDF5] dark:border-[#6EE7B7]/20 shadow-sm transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.97]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Synced User Context Strip (bottom, cleanly spaced) */}
          <div className="px-4 py-2 bg-surface-subtle/80 dark:bg-[#11271F] border-t border-[#D4DFD7] dark:border-[#6EE7B7]/20 font-mono text-[11px] leading-relaxed text-on-surface-muted dark:text-[#B7E4D1] break-words">
            {isAuthenticated ? (
              contextLoading ? (
                'Syncing Prakriti & scan context...'
              ) : contextError ? (
                <span className="text-risk">{contextError}</span>
              ) : (
                <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-safe shrink-0" />
                  <span>Context: {activeDosha || 'Unassessed'}</span>
                  {allergiesList.length > 0 && <span>• Allergies: {allergiesList.join(', ')}</span>}
                  {recentScansCount !== null && <span>• {recentScansCount} Recent Scans</span>}
                </span>
              )
            ) : (
              <span>
                Guest mode —{' '}
                <Link to="/auth" onClick={() => setOpen(false)} className="text-primary underline">
                  sign in
                </Link>{' '}
                to sync your Dosha &amp; scan context.
              </span>
            )}
          </div>

          {/* Compact Footer Actions */}
          <footer className="px-4 py-2.5 border-t border-[#D4DFD7] dark:border-[#6EE7B7]/20 bg-surface-card/90 dark:bg-[#16543D]/40 flex items-center justify-between gap-3">
            <Link
              to="/ayursaathi"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1.5 font-label text-label-sm text-primary hover:underline whitespace-nowrap"
            >
              <Bookmark className="w-3.5 h-3.5 shrink-0" />
              <span>Saved Bookmarks</span>
            </Link>

            <Link
              to="/ayursaathi"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 font-mono text-mono-sm text-on-surface-muted hover:text-on-surface whitespace-nowrap"
            >
              <span>Expand</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </Link>
          </footer>
        </aside>
      )}

      {/* Minimal Glassmorphic AI Chatbot Trigger with travelling emerald-gold hover border beam */}
      <span className="fab-ayursaathi-wrap transition-transform duration-200 hover:-translate-y-0.5 hover:scale-[1.03]">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? 'Close AyurSaathi AI' : 'Open AyurSaathi AI'}
          className="group fab-glass-ayursaathi rounded-full w-12 h-12 sm:w-auto sm:h-[52px] sm:px-5 inline-flex items-center justify-center gap-2 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          <span className="relative flex items-center justify-center">
            {open ? (
              <X className="w-5 h-5" strokeWidth={1.9} />
            ) : (
              <Sparkles className="w-5 h-5 transition-transform duration-200 group-hover:scale-110" strokeWidth={1.9} />
            )}
          </span>
          <span className="hidden sm:inline font-label text-[13.5px] font-medium tracking-[-0.01em] whitespace-nowrap">
            AyurSaathi
          </span>
        </button>
      </span>
    </div>
  );
}
