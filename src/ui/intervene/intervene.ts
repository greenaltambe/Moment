/**
 * Moment Intervention Shell Controller
 * Implements Phase 3 Behavioral Mindfulness Interventions:
 * - Conscious Confirmation (CONFIRM)
 * - Intent Timer (TIMER)
 * - Calm Breathing (BREATHE)
 * - Reduced-motion support and keyboard accessibility
 * - Window.location.replace() loop prevention invariant
 */

import { sanitizeUrlForDisplay } from '../../shared/urls.js';
import '../../shared/types.js';
import { initTheme } from '../theme.js';
import { leaveGate } from '../leave-gate.js';

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  const urlParams = new URLSearchParams(window.location.search);
  const targetUrl = urlParams.get('target') || '';
  const tabId = parseInt(urlParams.get('tabId') || '-1', 10);
  const nonce = urlParams.get('nonce') || '';
  const fallbackType = (urlParams.get('type') || 'CONFIRM').toUpperCase();
  const fallbackDuration = parseInt(urlParams.get('duration') || '0', 10);

  const headlineEl = document.getElementById('interventionHeadline')!;
  const subtitleEl = document.getElementById('interventionSubtitle')!;
  const destUrlEl = document.getElementById('destUrl')!;
  const btnComplete = document.getElementById('btnComplete') as HTMLButtonElement;
  const btnCancel = document.getElementById('btnCancel') as HTMLButtonElement;
  const statusMsg = document.getElementById('statusMsg')!;

  // Dynamic elements
  const breathePhaseText = document.getElementById('breathePhaseText')!;
  const timerContainer = document.getElementById('timerContainer')!;
  const timerDisplay = document.getElementById('timerDisplay')!;
  const timerProgressBar = document.getElementById('timerProgressBar')!;
  const intentionBox = document.getElementById('intentionBox')!;
  const intentionInput = document.getElementById('intentionText') as HTMLTextAreaElement;

  // Access Scope selection elements
  const scopeCardThisTab = document.getElementById('scopeCardThisTab');
  const scopeCardAllTabs = document.getElementById('scopeCardAllTabs');
  const scopeThisTab = document.getElementById('scopeThisTab') as HTMLInputElement | null;
  const scopeAllTabs = document.getElementById('scopeAllTabs') as HTMLInputElement | null;

  const scopeHelp = document.getElementById('scopeHelp');
  function updateScopeSelection() {
    if (scopeHelp && scopeThisTab && scopeAllTabs) {
      scopeHelp.textContent = scopeAllTabs.checked
        ? 'The site opens in every tab until your access time runs out.'
        : 'Only this tab opens the site. Your other tabs stay paused.';
    }
    if (scopeCardThisTab && scopeThisTab) {
      scopeCardThisTab.classList.toggle('selected', scopeThisTab.checked);
    }
    if (scopeCardAllTabs && scopeAllTabs) {
      scopeCardAllTabs.classList.toggle('selected', scopeAllTabs.checked);
    }
  }

  if (scopeThisTab) {
    scopeThisTab.addEventListener('change', updateScopeSelection);
  }
  if (scopeAllTabs) {
    scopeAllTabs.addEventListener('change', updateScopeSelection);
  }

  // Validation: Guard against missing or malformed navigation params
  if (!targetUrl || tabId === -1 || !nonce) {
    destUrlEl.textContent = 'Invalid or missing navigation parameters.';
    btnComplete.disabled = true;
    btnComplete.setAttribute('aria-disabled', 'true');
    statusMsg.textContent = 'Error: Navigation context could not be verified.';
    return;
  }

  // Safe destination display (textContent only, credential stripped)
  destUrlEl.textContent = sanitizeUrlForDisplay(targetUrl);

  let activeInterventionType = fallbackType;
  let activeDurationSeconds = fallbackDuration;
  let requireIntentionText = false;
  let timerInterval: ReturnType<typeof setInterval> | null = null;
  let isTimerCompleted = false;
  let customOpeningMessage: string | null = null;
  let activeVisitNumber = 0; // Above 0 only for escalating pauses
  let isLeaving = false; // True while this page is on its way somewhere else

  // A timed pause only advances while the page is on screen. The running mode fills these in.
  let holdPause = () => {};
  let resumePause = () => {};

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') resumePause();
    else holdPause();
  });

  const RENEWED_AT_KEY = 'momentPauseRenewedAt';
  const RENEW_LOOP_WINDOW_MS = 5000;

  // The scene reacts to these two attributes on the root element (see landscape.css)
  const root = document.documentElement;
  const setPhase = (phase: string) => {
    if (phase) root.dataset.phase = phase;
    else delete root.dataset.phase;
  };

  // Motion can be reduced by the operating system or in Moment's settings. Asked each time,
  // because the setting arrives from the background and can change while the page is open.
  const systemReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefersReducedMotion = () =>
    systemReducedMotion || document.documentElement.getAttribute('data-reduced-motion') === 'true';

  // Query background for authoritative intervention state
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    const justRenewed =
      Date.now() - Number(sessionStorage.getItem(RENEWED_AT_KEY) || 0) < RENEW_LOOP_WINDOW_MS;

    chrome.runtime.sendMessage(
      {
        type: 'GET_INTERVENTION',
        tabId,
        nonce,
      },
      (res: any) => {
        // Never run a timer that can't be completed
        if (res?.stale) {
          if (justRenewed) {
            statusMsg.textContent = 'A new pause would not start. Open the site again to retry.';
          } else {
            renewPause();
          }
          return;
        }
        if (res && res.success && res.data) {
          activeVisitNumber = res.data.visitNumber || 0;
          activeInterventionType = res.data.interventionType;
          activeDurationSeconds = res.data.durationSeconds;
          requireIntentionText = res.data.requireIntentionText;
          if (res.data.openingMessage) {
            customOpeningMessage = res.data.openingMessage;
            const openingBox = document.getElementById('openingMessageBox');
            const openingText = document.getElementById('openingMessageText');
            if (openingBox && openingText) {
              openingText.textContent = customOpeningMessage;
              openingBox.classList.remove('is-hidden');
            }
          }
          if (res.data.collectionName) {
            // Said on hover, instead of one more line on the screen
            destUrlEl.title = `From your '${res.data.collectionName}' collection`;
          }
        }
        setupInterventionUI();
        if (justRenewed) {
          statusMsg.textContent = 'That pause had gone stale, so here is a fresh one.';
        }
      }
    );

    // The pause may have expired, or been outgrown, while the tab was in the background
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || isLeaving) return;
      chrome.runtime.sendMessage({ type: 'GET_INTERVENTION', tabId, nonce }, (res: any) => {
        if (res?.stale && !isLeaving) renewPause();
      });
    });
  } else {
    // Standalone / demo fallback
    setupInterventionUI();
  }

  /** Swaps this page for a freshly issued pause (or the destination, if it is allowed now). */
  function renewPause() {
    isLeaving = true;
    holdPause();
    resumePause = () => {};
    btnComplete.disabled = true;
    btnComplete.setAttribute('aria-disabled', 'true');
    statusMsg.textContent = 'Starting a fresh pause…';

    chrome.runtime.sendMessage({ type: 'RENEW_INTERVENTION', targetUrl }, (res: any) => {
      if (res?.success && res.data?.url) {
        sessionStorage.setItem(RENEWED_AT_KEY, String(Date.now()));
        window.location.replace(res.data.url);
      } else {
        isLeaving = false;
        statusMsg.textContent = `Could not start a new pause: ${res?.error || 'Unknown error'}`;
      }
    });
  }

  /** An escalating pause also has to finish before an Intent Pass can be requested. */
  function syncIntentPassButtons() {
    const reason = document.getElementById('intentPassReason') as HTMLTextAreaElement | null;
    const hasReason = (reason?.value.trim().length ?? 0) >= 3;
    const mustWait = activeVisitNumber > 0 && !isTimerCompleted;
    document
      .querySelectorAll<HTMLButtonElement>('.btn-intent-duration')
      .forEach((b) => (b.disabled = !hasReason || mustWait));
  }

  /** Explains why the wait has grown. Nothing to explain on the first visit of the day. */
  function showVisitNote(waitSeconds: number) {
    if (activeVisitNumber < 2) return;
    const lastTwo = activeVisitNumber % 100;
    const suffix =
      lastTwo >= 11 && lastTwo <= 13
        ? 'th'
        : ['th', 'st', 'nd', 'rd'][activeVisitNumber % 10] || 'th';
    const minutes = Math.floor(waitSeconds / 60);
    const seconds = waitSeconds % 60;
    const wait = minutes ? `${minutes} min${seconds ? ` ${seconds} sec` : ''}` : `${seconds} seconds`;

    const visitNote = document.getElementById('visitNote')!;
    visitNote.textContent = `This is your ${activeVisitNumber}${suffix} visit today, so this one takes ${wait}.`;
    visitNote.classList.remove('is-hidden');
  }

  function updateCompletionButtonState() {
    if (isLeaving) return;
    if (activeVisitNumber > 0) syncIntentPassButtons();
    if (requireIntentionText) {
      const hasText = intentionInput.value.trim().length > 0;
      const canProceed = isTimerCompleted && hasText;
      btnComplete.disabled = !canProceed;
      btnComplete.setAttribute('aria-disabled', String(!canProceed));
      // Otherwise Continue just sits disabled with no hint as to why
      if (isTimerCompleted && !hasText) {
        statusMsg.textContent = 'Write a few words about why, then you can continue.';
      } else if (hasText && statusMsg.textContent?.startsWith('Write a few words')) {
        statusMsg.textContent = '';
      }
    } else {
      btnComplete.disabled = !isTimerCompleted;
      btnComplete.setAttribute('aria-disabled', String(!isTimerCompleted));
    }
  }

  if (intentionInput) {
    intentionInput.addEventListener('input', () => {
      updateCompletionButtonState();
    });
  }

  function setupInterventionUI() {
    if (requireIntentionText) {
      intentionBox.classList.remove('is-hidden');
    }

    if (activeVisitNumber > 0) {
      const description = document.querySelector('.intent-pass-description');
      if (description) {
        description.textContent =
          'Why do you need it right now, and for how long? Available once the pause is complete.';
      }
    }

    switch (activeInterventionType) {
      case 'BREATHE': {
        setupBreathingIntervention();
        break;
      }

      case 'TIMER': {
        setupTimerIntervention();
        break;
      }

      case 'CONFIRM':
      default: {
        setupConfirmIntervention();
        break;
      }
    }
  }

  // MODE A: Conscious Confirmation
  function setupConfirmIntervention() {
    headlineEl.textContent = 'Do you want to go in?';
    // Nothing to wait for: the sun simply stays up
    if (!prefersReducedMotion()) setPhase('done');
    isTimerCompleted = true;
    updateCompletionButtonState();
    statusMsg.textContent = 'Either answer is fine. Just choose it on purpose.';
  }

  // MODE B: Intent Timer
  function setupTimerIntervention() {
    const totalSeconds = activeDurationSeconds > 0 ? activeDurationSeconds : 5;
    let remainingSeconds = totalSeconds;

    headlineEl.textContent = 'Sit with it for a bit';
    if (!customOpeningMessage) {
      subtitleEl.textContent = 'Urges tend to pass. The site will still be there.';
    }
    timerContainer.classList.remove('is-hidden');
    // Long escalated waits read better as minutes and seconds
    const formatWait = (seconds: number) =>
      seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    timerDisplay.textContent = formatWait(remainingSeconds);

    isTimerCompleted = false;
    updateCompletionButtonState();
    showVisitNote(totalSeconds);

    root.dataset.mode = 'timer';
    root.style.setProperty('--t', '0');

    const durationMs = totalSeconds * 1000;
    let bankedMs = 0; // On-screen time from before the latest interruption
    let runningSince = 0;

    const tick = () => {
      const elapsed = bankedMs + (Date.now() - runningSince);
      const remainingMs = Math.max(0, durationMs - elapsed);
      const secondsLeft = Math.ceil(remainingMs / 1000);

      timerDisplay.textContent = formatWait(secondsLeft);
      // The thin line unwinds, and the sun moves on, as the wait runs
      const percent = (remainingMs / durationMs) * 100;
      timerProgressBar.style.width = `${percent}%`;
      root.style.setProperty('--t', String(1 - remainingMs / durationMs));

      if (remainingMs <= 0) {
        if (timerInterval) clearInterval(timerInterval);
        timerInterval = null;
        isTimerCompleted = true;
        timerDisplay.textContent = '0s';
        timerProgressBar.style.width = '0%';
        root.style.setProperty('--t', '1');
        statusMsg.textContent = 'That is the whole wait. Still want to go in?';
        updateCompletionButtonState();
      }
    };

    holdPause = () => {
      if (!timerInterval) return;
      clearInterval(timerInterval);
      timerInterval = null;
      bankedMs += Date.now() - runningSince;
    };
    resumePause = () => {
      if (timerInterval || isTimerCompleted) return;
      runningSince = Date.now();
      timerInterval = setInterval(tick, 100);
      if (bankedMs > 0) statusMsg.textContent = 'The timer waited for you while you were away.';
    };

    // A page opened in a background tab waits until it is looked at
    if (document.visibilityState === 'visible') resumePause();
  }

  // MODE C: Calm Breathing
  function setupBreathingIntervention() {
    headlineEl.textContent = 'Take a breath';
    if (!customOpeningMessage) {
      subtitleEl.textContent = 'Let your shoulders drop, and follow along.';
    }

    breathePhaseText.classList.remove('is-hidden');

    isTimerCompleted = false;
    updateCompletionButtonState();

    // 4-Phase box breathing: Inhale (4s), Hold (2s), Exhale (4s), Rest (2s) = 12s total
    const phases = [
      { name: 'Breathe in', duration: 4000, className: 'inhale' },
      { name: 'Hold it there', duration: 2000, className: 'hold' },
      { name: 'And let it go', duration: 4000, className: 'exhale' },
      { name: 'Rest', duration: 2000, className: 'rest' },
    ];

    let currentPhaseIdx = 0;
    let cycleCount = 0;
    let phaseTimeout: ReturnType<typeof setTimeout> | null = null;
    let wasInterrupted = false;
    const cycleMs = phases.reduce((total, phase) => total + phase.duration, 0);
    // One cycle for a standard pause; an escalating one repeats until its duration is covered
    const requiredCycles = activeVisitNumber
      ? Math.max(1, Math.ceil((activeDurationSeconds * 1000) / cycleMs))
      : 1;
    showVisitNote((requiredCycles * cycleMs) / 1000);

    function runBreathingPhase() {
      const phase = phases[currentPhaseIdx];
      const stillOrb = prefersReducedMotion();
      breathePhaseText.textContent = stillOrb
        ? `[Phase ${currentPhaseIdx + 1} of 4] ${phase.name}`
        : phase.name;

      if (!stillOrb) {
        setPhase(phase.className);
        // Each instruction drifts in rather than snapping into place
        breathePhaseText.animate?.(
          [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
          { duration: 700, easing: 'ease-out' }
        );
      }

      phaseTimeout = setTimeout(() => {
        currentPhaseIdx++;
        if (currentPhaseIdx >= phases.length) {
          currentPhaseIdx = 0;
          cycleCount++;
        }

        if (cycleCount >= requiredCycles) {
          phaseTimeout = null;
          if (wasInterrupted) statusMsg.textContent = '';
          breathePhaseText.textContent = 'Nicely done. Still want to go in?';
          // The sun stays up and rests, instead of dropping the moment you are done
          if (!prefersReducedMotion()) setPhase('done');
          isTimerCompleted = true;
          updateCompletionButtonState();
        } else {
          runBreathingPhase();
        }
      }, phase.duration);
    }

    // An interrupted breath starts over from the inhale; breaths already finished still count
    holdPause = () => {
      if (!phaseTimeout) return;
      clearTimeout(phaseTimeout);
      phaseTimeout = null;
      currentPhaseIdx = 0;
      wasInterrupted = true;
      setPhase('');
    };
    resumePause = () => {
      if (phaseTimeout || isTimerCompleted) return;
      if (wasInterrupted) {
        statusMsg.textContent = 'Welcome back. Let us take that breath again.';
      }
      // Let the scene settle at its resting position first. Without this flush the first
      // inhale can start from the finished position and never visibly rise.
      void root.offsetWidth;
      runBreathingPhase();
    };

    if (document.visibilityState === 'visible') resumePause();
  }

  // Completion Handler
  btnComplete.addEventListener('click', () => {
    if (!isTimerCompleted) return;

    isLeaving = true;
    btnComplete.disabled = true;
    btnComplete.setAttribute('aria-disabled', 'true');
    statusMsg.textContent = 'Opening it…';

    const intentionText = intentionInput ? intentionInput.value.trim() : '';
    const unlockScope = scopeAllTabs && scopeAllTabs.checked
      ? 'ALL_TABS_UNTIL_EXPIRATION'
      : 'THIS_TAB_ONLY';

    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage(
        {
          type: 'COMPLETE_INTERVENTION',
          tabId,
          targetUrl,
          nonce,
          intentionText,
          unlockScope,
        },
        (res: any) => {
          if (res && res.success && res.data?.targetUrl) {
            const scopeMsg = unlockScope === 'ALL_TABS_UNTIL_EXPIRATION'
              ? 'Go ahead. Every tab is open for 5 minutes.'
              : 'Go ahead. You have 5 minutes.';
            statusMsg.textContent = scopeMsg;
            // Mandatory Invariant: Use window.location.replace to eliminate back-button loops
            window.location.replace(res.data.targetUrl);
          } else if (res?.stale) {
            renewPause();
          } else {
            isLeaving = false;
            statusMsg.textContent = `Authorization failed: ${res?.error || 'Unknown error'}`;
            btnComplete.disabled = false;
            btnComplete.setAttribute('aria-disabled', 'false');
          }
        }
      );
    } else {
      statusMsg.textContent = 'Demo Mode: window.location.replace() simulated.';
    }
  });

  // Cancellation Handler
  btnCancel.addEventListener('click', () => {
    isLeaving = true;
    if (timerInterval) clearInterval(timerInterval);

    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage(
        {
          type: 'CANCEL_INTERVENTION',
          tabId,
          nonce,
        },
        () => leaveGate()
      );
    } else {
      leaveGate();
    }
  });

  // Intent Pass elements and handlers
  const btnToggleIntentPass = document.getElementById('btnToggleIntentPass');
  const intentPassOptions = document.getElementById('intentPassOptions');
  const durationButtons = document.querySelectorAll<HTMLButtonElement>('.btn-intent-duration');

  if (btnToggleIntentPass && intentPassOptions) {
    btnToggleIntentPass.addEventListener('click', () => {
      const isExpanded = btnToggleIntentPass.getAttribute('aria-expanded') === 'true';
      btnToggleIntentPass.setAttribute('aria-expanded', String(!isExpanded));
      intentPassOptions.classList.toggle('is-hidden', isExpanded);
    });
  }

  const intentPassReason = document.getElementById('intentPassReason') as HTMLTextAreaElement | null;
  intentPassReason?.addEventListener('input', syncIntentPassButtons);

  durationButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const durationMs = parseInt(btn.getAttribute('data-duration') || '900000', 10);
      const minutes = Math.round(durationMs / 60000);

      // Disable buttons while processing
      isLeaving = true;
      durationButtons.forEach((b) => (b.disabled = true));
      btnComplete.disabled = true;
      btnComplete.setAttribute('aria-disabled', 'true');
      btnCancel.disabled = true;
      statusMsg.textContent = `Activating ${minutes}-minute Intent Pass...`;

      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage(
          {
            type: 'REQUEST_INTENT_PASS',
            tabId,
            durationMs,
            intentionText: intentPassReason ? intentPassReason.value.trim() : '',
          },
          (res: any) => {
            if (res && res.success && res.data?.destinationUrl) {
              statusMsg.textContent = `Intent Pass active (${minutes}m). Loading...`;
              // Mandatory Invariant: Use window.location.replace to eliminate back-button loops
              window.location.replace(res.data.destinationUrl);
            } else if (res?.stale) {
              renewPause();
            } else {
              isLeaving = false;
              statusMsg.textContent = `Could not activate Intent Pass: ${res?.error || 'Unknown error'}`;
              syncIntentPassButtons();
              btnCancel.disabled = false;
              updateCompletionButtonState();
            }
          }
        );
      } else {
        statusMsg.textContent = `Demo Mode: Intent Pass for ${minutes}m activated.`;
      }
    });
  });

  // --- MOBILE SOFT KEYBOARD AUTO-SCROLL FIX ---
  document.addEventListener('focusin', (e) => {
    const target = e.target as HTMLElement;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      setTimeout(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    }
  });
});
