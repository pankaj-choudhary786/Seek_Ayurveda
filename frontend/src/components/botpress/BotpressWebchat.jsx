import React, { useEffect, useRef, useState } from 'react';
import { Bot, Sparkles, AlertCircle } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

const BOTPRESS_SCRIPT_URL = (import.meta.env.VITE_BOTPRESS_SCRIPT_URL || '').trim();
const EMBED_CONTAINER_ID = 'bp-embedded-webchat';

const BOTPRESS_WEBCHAT_CONFIG = {
  botId: '0614043d-8729-4050-9606-a2c9bc46e583',
  clientId: '27f82f1a-c0ce-43d0-a479-330a6e67e0ac',
  configuration: {
    version: 'v2',
    composerPlaceholder: 'Ask about herbs, Dosha, or diet…',
    botName: '',
    botDescription: '',
    translations: {
      'header.defaultBotName': '',
    },
    website: {},
    email: {},
    phone: { title: '', link: '' },
    termsOfService: {},
    privacyPolicy: {},
    color: '#14533B',
    variant: 'solid',
    headerVariant: 'solid',
    fontFamily: 'Inter',
    radius: 1.5,
    feedbackEnabled: false,
    footer: '[Powered by Botpress](https://botpress.com/?from=webchat)',
    soundEnabled: false,
    proactiveMessageEnabled: false,
    conversationHistory: true,
    homePageEnabled: false,
    mainCardEnabled: false,
    conversationStartersEnabled: false,
    conversationStarters: [],
    conversationStartersDisplayStyle: 'cards',
    embeddedChatId: EMBED_CONTAINER_ID,
  },
};

function getAvatarUrl() {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/ayursaathi-logo.png`;
  }
  return '/ayursaathi-logo.png';
}

/**
 * Minimal, clean theme stylesheet for Botpress Shadow DOM.
 * Keeps Botpress's native composer/message geometry intact while framing
 * the AyurSaathi logo cleanly in the navbar and centered in the chat background.
 */
function buildBotpressStylesheet(isDark) {
  const bg = isDark ? '#142F25' : '#F4F8F5';
  const card = isDark ? '#1B3E31' : '#FFFFFF';
  const border = isDark ? 'rgba(110, 231, 183, 0.2)' : '#D4DFD7';
  const text = isDark ? '#ECFDF5' : '#12201B';
  const muted = isDark ? '#B7E4D1' : '#53675E';
  const headerBg = isDark ? '#16543D' : '#14533B';
  const scrollThumb = isDark ? 'rgba(110,231,183,0.22)' : 'rgba(20,83,59,0.2)';
  const logoUrl = getAvatarUrl();
  const watermarkCircle = isDark ? 'rgba(234, 242, 237, 0.10)' : 'rgba(20, 83, 59, 0.06)';
  const avatarBg = isDark ? '#EAF2ED' : '#F6FAF7';

  return `
    .bpReset, .bpWebchat, .bpEmbeddedWebchat {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif !important;
      background: ${bg} !important;
      color: ${text} !important;
    }

    /* Hide Botpress's duplicate internal header (our React AyurSaathi navbar sits cleanly above) */
    .bpHeaderContainer {
      display: none !important;
      height: 0 !important;
      min-height: 0 !important;
      padding: 0 !important;
      border: none !important;
    }

    /* Hide any duplicate bot name, avatar, or intro card inside the chat window */
    .bpMessageListInfoContainer,
    .bpMessageListIntroContainer,
    .bpMessageListEmpty,
    .bpMainCardContainer,
    .bpMessageAvatarContainer,
    .bpHeaderContentDescription,
    .bpMessageListMarquee,
    [class*="BotInfo" i],
    [class*="botInfo" i],
    [class*="Intro" i],
    [class*="Empty" i] {
      display: none !important;
    }

    /* Glassy circular badge for any AyurSaathi logo rendered inside Botpress Shadow DOM */
    img[src*="ayursaathi-logo"] {
      border-radius: 9999px !important;
      background: ${isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(20, 83, 59, 0.10)'} !important;
      border: 1px solid ${isDark ? 'rgba(255, 255, 255, 0.34)' : 'rgba(20, 83, 59, 0.24)'} !important;
      backdrop-filter: blur(16px) saturate(180%) !important;
      -webkit-backdrop-filter: blur(16px) saturate(180%) !important;
      box-shadow: ${
        isDark
          ? 'inset 0 1px 0 rgba(255, 255, 255, 0.45), 0 8px 24px -6px rgba(0, 0, 0, 0.42)'
          : 'inset 0 1px 0 rgba(255, 255, 255, 0.85), 0 8px 22px -6px rgba(20, 83, 59, 0.24)'
      } !important;
      padding: 6px !important;
      box-sizing: border-box !important;
      object-fit: contain !important;
      overflow: visible !important;
    }

    /* Clean solid chat background — logo stays solely in the top navbar */
    .bpMessageListViewport {
      position: relative !important;
      background-color: ${bg} !important;
      background-image: none !important;
    }
    .bpMessageListViewport > *,
    .bpMessageContainer,
    .bpMessageContainer[data-direction="system"],
    .bpMessageContainer[data-direction="system"] > *,
    .bpMessageListContainer,
    .bpMessageList,
    .bpMessageListMarquee {
      background: transparent !important;
      background-color: transparent !important;
    }
    .bpMessageListViewport::-webkit-scrollbar {
      width: 5px;
    }
    .bpMessageListViewport::-webkit-scrollbar-thumb {
      background: ${scrollThumb};
      border-radius: 999px;
    }
    .bpMessageContainer[data-direction="incoming"] .bpMessageBlocksBubble {
      background: ${card} !important;
      color: ${text} !important;
      border: 1px solid ${border} !important;
    }
    .bpComposerContainer {
      background: ${card} !important;
      border-top: 1px solid ${border} !important;
    }
    .bpComposerFooter {
      color: ${muted} !important;
    }
    button[aria-label*="Restart" i],
    button[aria-label*="Reset" i],
    button[aria-label*="Refresh" i],
    button[title*="Restart" i],
    .bpHeaderRestartButton,
    button.bpHeaderContentActionRestart,
    .bpFab,
    .bpFabWrapper {
      display: none !important;
      visibility: hidden !important;
      pointer-events: none !important;
    }
  `;
}

function applyThemeStyleInShadow(root, cssText) {
  if (!root) return;
  const applyTo = (node) => {
    if (!node) return;
    if (node instanceof ShadowRoot) {
      let styleEl = node.getElementById('sa-bp-theme');
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'sa-bp-theme';
        node.appendChild(styleEl);
      }
      styleEl.textContent = cssText;
    }
    if (node.querySelectorAll) {
      node.querySelectorAll('*').forEach((el) => {
        if (el.shadowRoot) applyTo(el.shadowRoot);
      });
    }
  };
  applyTo(root);
}

function hideBotpressRestartButtons(root) {
  if (!root) return;
  const matcher = /restart|reset|refresh|reload/i;
  const scan = (node) => {
    if (!node || !node.querySelectorAll) return;
    node.querySelectorAll('button').forEach((btn) => {
      const label = `${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('title') || ''} ${btn.className || ''}`;
      if (matcher.test(label)) {
        btn.style.setProperty('display', 'none', 'important');
      }
    });
    // Hide any duplicate Botpress info/intro/description card inside the chat window
    node.querySelectorAll('[class*="InfoContainer"], [class*="IntroContainer"], [class*="MainCard"], [class*="Description"], [class*="Subtitle"], [class*="Empty"]').forEach((el) => {
      el.style.setProperty('display', 'none', 'important');
    });
    // Replace/hide Botpress's fallback "Bot" label inside the chat window
    node.querySelectorAll('h1, h2, h3, h4, p, span, div').forEach((el) => {
      if (el.children.length === 0 && (el.textContent || '').trim().toLowerCase() === 'bot') {
        el.textContent = '';
        el.style.setProperty('display', 'none', 'important');
      }
    });
    node.querySelectorAll('*').forEach((el) => {
      if (el.shadowRoot) scan(el.shadowRoot);
    });
  };
  scan(root);
}

function styleBotpressLogosInShadow(root, isDark) {
  if (!root) return;
  const bg = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(20, 83, 59, 0.10)';
  const border = isDark ? '1px solid rgba(255, 255, 255, 0.34)' : '1px solid rgba(20, 83, 59, 0.24)';
  const shadow = isDark
    ? 'inset 0 1px 0 rgba(255, 255, 255, 0.45), 0 8px 24px -6px rgba(0, 0, 0, 0.42)'
    : 'inset 0 1px 0 rgba(255, 255, 255, 0.85), 0 8px 22px -6px rgba(20, 83, 59, 0.24)';

  const apply = (node) => {
    if (!node || !node.querySelectorAll) return;
    node.querySelectorAll('img[src*="ayursaathi-logo"]').forEach((img) => {
      const size = Math.max(img.getBoundingClientRect?.().width || 0, img.width || 0);
      const pad = size >= 48 ? '8px' : '3px';
      img.style.setProperty('border-radius', '9999px', 'important');
      img.style.setProperty('background', bg, 'important');
      img.style.setProperty('border', border, 'important');
      img.style.setProperty('backdrop-filter', 'blur(16px) saturate(180%)', 'important');
      img.style.setProperty('-webkit-backdrop-filter', 'blur(16px) saturate(180%)', 'important');
      img.style.setProperty('box-shadow', shadow, 'important');
      img.style.setProperty('padding', pad, 'important');
      img.style.setProperty('box-sizing', 'border-box', 'important');
      img.style.setProperty('object-fit', 'contain', 'important');
      const wrap = img.parentElement;
      if (wrap && wrap.tagName === 'SPAN') {
        wrap.style.setProperty('overflow', 'visible', 'important');
        wrap.style.setProperty('background', 'transparent', 'important');
      }
    });
    node.querySelectorAll('*').forEach((el) => {
      if (el.shadowRoot) apply(el.shadowRoot);
    });
  };
  apply(root);
}

function extractBotpressMessages(root) {
  if (!root) return [];
  const results = [];
  const collect = (node) => {
    if (!node || !node.querySelectorAll) return;
    const containers = node.querySelectorAll(
      '.bpMessageContainer[data-direction="outgoing"], .bpMessageContainer[data-direction="incoming"]'
    );
    if (containers.length > 0) {
      containers.forEach((el) => {
        const direction = el.getAttribute('data-direction');
        const bubble =
          el.querySelector('.bpMessageBlocksBubble') ||
          el.querySelector('.bpMessageBlocksTextText') ||
          el;
        const text = (bubble?.innerText || bubble?.textContent || '').replace(/\s+/g, ' ').trim();
        if (!text || text.toLowerCase() === 'bot') return;
        results.push({
          role: direction === 'outgoing' ? 'user' : 'assistant',
          text,
        });
      });
    }
    node.querySelectorAll('*').forEach((el) => {
      if (el.shadowRoot) collect(el.shadowRoot);
    });
  };
  collect(root);
  return results;
}

export default function BotpressWebchat({
  userContext = null,
  compact = false,
  onMessagesChange = null,
}) {
  const { isDark } = useTheme();
  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;
  const onMessagesChangeRef = useRef(onMessagesChange);
  onMessagesChangeRef.current = onMessagesChange;
  const lastMessagesKeyRef = useRef('');
  const [status, setStatus] = useState(BOTPRESS_SCRIPT_URL ? 'loading' : 'unconfigured');
  const [errorMsg, setErrorMsg] = useState('');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!BOTPRESS_SCRIPT_URL) {
      setStatus('unconfigured');
      return undefined;
    }

    let cancelled = false;
    let pollTimer = null;
    const themeMode = isDark ? 'dark' : 'light';

    const initEmbedded = () => {
      if (cancelled || !mountedRef.current) return;
      const container = document.getElementById(EMBED_CONTAINER_ID);
      if (!container) return;

      try {
        const cssText = buildBotpressStylesheet(isDark);
        window.botpress.init({
          ...BOTPRESS_WEBCHAT_CONFIG,
          configuration: {
            ...BOTPRESS_WEBCHAT_CONFIG.configuration,
            botAvatar: getAvatarUrl(),
            themeMode,
            embeddedChatId: EMBED_CONTAINER_ID,
            additionalStylesheet: cssText,
          },
        });
        setStatus('ready');
        const observedRoots = new WeakSet();
        let observer = null;
        const observeAllShadowRoots = (root) => {
          if (!root || !observer) return;
          if (!observedRoots.has(root)) {
            observedRoots.add(root);
            observer.observe(root, { childList: true, subtree: true });
          }
          if (root.querySelectorAll) {
            root.querySelectorAll('*').forEach((el) => {
              if (el.shadowRoot) observeAllShadowRoots(el.shadowRoot);
            });
          }
        };

        const emitMessages = () => {
          if (typeof onMessagesChangeRef.current !== 'function') return;
          const msgs = extractBotpressMessages(container);
          if (msgs.length === 0) return;
          const key = JSON.stringify(msgs);
          if (key === lastMessagesKeyRef.current) return;
          lastMessagesKeyRef.current = key;
          onMessagesChangeRef.current(msgs);
        };

        const syncShadow = () => {
          applyThemeStyleInShadow(container, cssText);
          hideBotpressRestartButtons(container);
          styleBotpressLogosInShadow(container, isDarkRef.current);
          observeAllShadowRoots(container);
          emitMessages();
        };
        observer = new MutationObserver(() => {
          hideBotpressRestartButtons(container);
          styleBotpressLogosInShadow(container, isDarkRef.current);
          observeAllShadowRoots(container);
          emitMessages();
        });
        syncShadow();
        pollTimer = window.setTimeout(syncShadow, 350);
        window.setTimeout(syncShadow, 1000);
        window.setTimeout(syncShadow, 2500);
        window.__saBpObserver?.disconnect?.();
        window.__saBpObserver = observer;
        try {
          window.botpress?.open?.();
        } catch {
          // ignore if already open
        }
      } catch (err) {
        if (!cancelled && mountedRef.current) {
          setErrorMsg(err?.message || 'Unable to initialize Botpress webchat.');
          setStatus('error');
        }
      }
    };

    const waitForBotpressGlobal = () => {
      let tries = 0;
      const poll = () => {
        if (cancelled) return;
        if (window.botpress && typeof window.botpress.init === 'function') {
          initEmbedded();
          return;
        }
        tries += 1;
        if (tries < 200) {
          pollTimer = window.setTimeout(poll, 50);
        } else if (!cancelled && mountedRef.current) {
          setErrorMsg('Botpress script loaded, but window.botpress.init did not initialize.');
          setStatus('error');
        }
      };
      poll();
    };

    const existingInject = document.querySelector(`script[src="${BOTPRESS_SCRIPT_URL}"]`);
    if (existingInject) {
      waitForBotpressGlobal();
    } else {
      const script = document.createElement('script');
      script.src = BOTPRESS_SCRIPT_URL;
      script.async = true;
      script.onload = waitForBotpressGlobal;
      script.onerror = () => {
        if (!cancelled && mountedRef.current) {
          setErrorMsg('Failed to load Botpress inject.js. Check VITE_BOTPRESS_SCRIPT_URL.');
          setStatus('error');
        }
      };
      document.body.appendChild(script);
    }

    return () => {
      cancelled = true;
      if (pollTimer) window.clearTimeout(pollTimer);
    };
  }, [isDark]);

  // Live-update Shadow DOM theme immediately on Light <-> Dark toggle
  useEffect(() => {
    if (status !== 'ready') return;
    const container = document.getElementById(EMBED_CONTAINER_ID);
    if (!container) return;
    applyThemeStyleInShadow(container, buildBotpressStylesheet(isDark));
    hideBotpressRestartButtons(container);
    styleBotpressLogosInShadow(container, isDark);
  }, [isDark, status]);

  // Sync user Dosha, allergy, and scan context
  useEffect(() => {
    if (status !== 'ready' || !userContext) return;
    const payload = {
      dosha: userContext.dosha || userContext.dosha_profile?.primary || 'unassessed',
      secondary_dosha: userContext.dosha_profile?.secondary || '',
      allergies: (userContext.allergies || userContext.health_profile?.allergies || []).join(', '),
      dietary_preference:
        userContext.dietary_preference || userContext.health_profile?.dietary_preference || '',
      is_pregnant: String(
        Boolean(userContext.is_pregnant ?? userContext.health_profile?.is_pregnant)
      ),
      recent_scan_summary:
        userContext.recent_scan_summary ||
        (Array.isArray(userContext.recent_scans)
          ? userContext.recent_scans
              .slice(0, 3)
              .map((s) => `${s.product_name || 'Product'} (${s.safety_score ?? '?'}/100)`)
              .join('; ')
          : ''),
    };
    try {
      window.botpress?.updateUser?.({ data: payload });
    } catch {
      // ignore if still connecting
    }
  }, [status, userContext]);

  if (status === 'unconfigured') {
    return (
      <div
        className={`rounded-xl border border-dashed border-outline bg-surface p-4 flex flex-col gap-2.5 text-center items-center ${
          compact ? 'py-5' : 'py-10'
        }`}
      >
        <div className="w-10 h-10 rounded-xl bg-surface-subtle text-primary flex items-center justify-center">
          <Bot className="w-5 h-5" />
        </div>
        <div className="flex flex-col gap-1 max-w-sm">
          <p className="font-title text-title-md text-on-surface">Botpress Webchat Ready</p>
          <p className="font-body text-body-sm text-on-surface-muted">
            Configure <code className="font-mono text-mono-sm text-primary">VITE_BOTPRESS_SCRIPT_URL</code>{' '}
            in <code className="font-mono text-mono-sm">.env</code> to mount the live AyurSaathi bot.
          </p>
        </div>
        {userContext && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-safe-tint text-safe font-mono text-mono-sm">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Context payload synced &amp; ready</span>
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden bg-surface ${
        compact
          ? 'h-[min(440px,60dvh)] rounded-none border-0'
          : 'h-[min(600px,72dvh)] rounded-xl border border-outline'
      }`}
    >
      <div id={EMBED_CONTAINER_ID} className="w-full h-full" />

      {status === 'loading' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface text-on-surface-muted">
          <Bot className="w-5 h-5 text-primary animate-pulse" />
          <span className="font-body text-body-sm">Connecting to AyurSaathi...</span>
        </div>
      )}

      {status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-5 bg-surface text-center">
          <AlertCircle className="w-5 h-5 text-risk" />
          <p className="font-body text-body-sm text-risk">{errorMsg}</p>
        </div>
      )}
    </div>
  );
}
