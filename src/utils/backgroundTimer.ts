/**
 * Background-resilient Web Worker ticker, Service Worker persistent OS notifications,
 * and pre-unlocked Web Audio engine so Break Mode alerts reliably even when the user
 * switches to another app, minimizes the browser, or works in another tab.
 */

let sharedAudioCtx: AudioContext | null = null;
let keepAliveOsc: OscillatorNode | null = null;
let keepAliveGain: GainNode | null = null;
let swRegPromise: Promise<ServiceWorkerRegistration | null> | null = null;

function getAudioContextClass(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

/**
 * Call inside a real user gesture (e.g., clicking "Start cycle" / "Test 10s")
 * to unlock Web Audio so alarms still play cleanly when the tab is in the background.
 */
export function unlockAlarmAudio(): void {
  try {
    const AudioCtx = getAudioContextClass();
    if (!AudioCtx) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    // Emit a 1-sample silent buffer to firmly unlock Safari / Chrome autoplay gate
    const buffer = sharedAudioCtx.createBuffer(1, 1, 22050);
    const src = sharedAudioCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(sharedAudioCtx.destination);
    src.start(0);
  } catch {
    // Ignore audio context errors on restricted environments
  }
}

/**
 * Keeps the browser tab's Web Audio pipeline softly awake (inaudible gain = 0.00001)
 * ONLY while an active Web Break Mode cycle is running, preventing Chrome/Edge/Safari
 * from freezing or discarding the background tab while the user is in another app.
 */
export function setBackgroundKeepAlive(active: boolean): void {
  try {
    if (!active) {
      if (keepAliveOsc) {
        try {
          keepAliveOsc.stop();
          keepAliveOsc.disconnect();
        } catch {
          // Ignore
        }
        keepAliveOsc = null;
      }
      if (keepAliveGain) {
        try {
          keepAliveGain.disconnect();
        } catch {
          // Ignore
        }
        keepAliveGain = null;
      }
      return;
    }

    unlockAlarmAudio();
    if (!sharedAudioCtx || keepAliveOsc) return;

    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.frequency.value = 30; // Sub-bass silent heartbeat
    gain.gain.value = 0.00001; // Completely inaudible
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start();
    keepAliveOsc = osc;
    keepAliveGain = gain;
  } catch {
    // Ignore
  }
}

/**
 * Crisp harmonic Web Audio alarm chime fallback that plays even if HTMLAudioElement.play()
 * is rejected in a background tab. Returns a stop handle.
 */
export function playWebAudioChimeLoop(maxLoops?: number): () => void {
  let stopped = false;
  let timerId: number | undefined;
  let count = 0;

  const playBurst = () => {
    if (stopped) return;
    if (typeof maxLoops === 'number' && count >= maxLoops) {
      stopped = true;
      return;
    }
    count += 1;

    try {
      const AudioCtx = getAudioContextClass();
      if (!AudioCtx) return;
      if (!sharedAudioCtx) {
        sharedAudioCtx = new AudioCtx();
      }
      if (sharedAudioCtx.state === 'suspended') {
        sharedAudioCtx.resume().catch(() => {});
      }

      const ctx = sharedAudioCtx;
      const now = ctx.currentTime + 0.03;
      const notes = [587.33, 739.99, 880.0, 1174.66]; // D5 - F#5 - A5 - D6 crystal triad

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.24, now + idx * 0.14 + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.58);
      });
    } catch {
      // Ignore
    }

    if (!stopped) {
      timerId = window.setTimeout(playBurst, 2200);
    }
  };

  playBurst();

  return () => {
    stopped = true;
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
    }
  };
}

/**
 * Dedicated Blob Web Worker 1-second ticker.
 * Unlike main-thread window.setInterval, Web Workers are NOT throttled to 60s
 * when the user switches to another app or minimizes the browser window.
 */
export function startBackgroundWorkerTicker(onTick: (now: number) => void): () => void {
  let worker: Worker | null = null;
  let blobUrl: string | null = null;
  let fallbackId: number | null = null;
  let stopped = false;

  try {
    if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
      const code = `
        let timer = setInterval(() => {
          self.postMessage(Date.now());
        }, 1000);
        self.onmessage = (e) => {
          if (e.data === 'stop') {
            clearInterval(timer);
            self.close();
          }
        };
      `;
      const blob = new Blob([code], { type: 'application/javascript' });
      blobUrl = URL.createObjectURL(blob);
      worker = new Worker(blobUrl);
      worker.onmessage = (e) => {
        if (!stopped) onTick(typeof e.data === 'number' ? e.data : Date.now());
      };
      worker.onerror = () => {
        if (!stopped && fallbackId === null) {
          fallbackId = window.setInterval(() => onTick(Date.now()), 1000);
        }
      };
    }
  } catch {
    worker = null;
  }

  if (!worker) {
    fallbackId = window.setInterval(() => onTick(Date.now()), 1000);
  }

  // Also trigger immediately on tab visibility/focus resume
  const handleResume = () => {
    if (!stopped) onTick(Date.now());
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleResume);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('focus', handleResume);
  }

  return () => {
    stopped = true;
    if (worker) {
      try {
        worker.postMessage('stop');
        worker.terminate();
      } catch {
        // Ignore
      }
      worker = null;
    }
    if (blobUrl) {
      URL.revokeObjectURL(blobUrl);
      blobUrl = null;
    }
    if (fallbackId !== null) {
      window.clearInterval(fallbackId);
      fallbackId = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleResume);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', handleResume);
    }
  };
}

/**
 * Registers the lightweight notification Service Worker on Web/PWA.
 */
export function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!swRegPromise) {
    swRegPromise = navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then(async (reg) => {
        try {
          await navigator.serviceWorker.ready;
        } catch {
          // Ignore
        }
        return reg;
      })
      .catch(() => null);
  }
  return swRegPromise;
}

export interface WebNotifOptions {
  tag?: string;
  requireInteraction?: boolean;
  silent?: boolean;
  data?: Record<string, unknown>;
  actions?: Array<{ action: string; title: string }>;
}

/**
 * Fires a persistent OS-level notification visible even when the user is in another app.
 * Prefers Service Worker showNotification (supports requireInteraction + action buttons + mobile PWA)
 * and falls back cleanly to standard Web Notification API.
 */
export async function showPersistentWebNotification(
  title: string,
  body: string,
  opts: WebNotifOptions = {}
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const tag = opts.tag ?? 'todolist-interval-alarm';
  const requireInteraction = opts.requireInteraction !== false;

  // 1. Try Service Worker showNotification first (works over other apps & supports actions)
  try {
    if ('serviceWorker' in navigator) {
      const reg = (await registerNotificationServiceWorker()) || (await navigator.serviceWorker.getRegistration('/'));
      if (reg && 'showNotification' in reg) {
        const swOpts: NotificationOptions & {
          renotify?: boolean;
          vibrate?: number[];
          actions?: Array<{ action: string; title: string }>;
        } = {
          body,
          icon: '/apple-touch-icon.png',
          badge: '/apple-touch-icon.png',
          tag,
          renotify: true,
          requireInteraction,
          silent: !!opts.silent,
          vibrate: [260, 120, 260, 120, 380],
          data: opts.data ?? {},
        };
        if (opts.actions && opts.actions.length > 0) {
          swOpts.actions = opts.actions;
        }
        await reg.showNotification(title, swOpts);
        return true;
      }
    }
  } catch {
    // Fall through to window.Notification
  }

  // 2. Fallback to window.Notification with requireInteraction + click-to-focus
  try {
    const n = new Notification(title, {
      body,
      icon: '/apple-touch-icon.png',
      tag,
      requireInteraction,
      silent: !!opts.silent,
    });
    n.onclick = () => {
      try {
        window.focus();
        n.close();
      } catch {
        // Ignore
      }
    };
    return true;
  } catch {
    return false;
  }
}

/**
 * Detects whether the user is viewing in iOS Safari browser (NOT native Capacitor .IPA
 * and NOT installed as a Home Screen PWA), where Apple blocks background web notifications.
 */
export function isIosSafariBrowserTab(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIos) return false;
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  return !isStandalone;
}
