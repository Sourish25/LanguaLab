import { useCallback, useEffect, useRef, useState } from 'react';
import { playSound } from '../domain/soundFx';
import type { AppRole } from '../types/domain';

export interface CopyPasteGuardState {
  lastNotice: string | null;
  sessionBlockedAttempts: number;
  sessionFocusLosses: number;
  clearNotice: () => void;
}

export interface CopyPasteGuardOptions {
  activeSession?: boolean;
  onFocusLoss?: () => void;
}

export function useCopyPasteGuard(
  role: AppRole | null,
  onBlockedAttempt?: () => void,
  options?: CopyPasteGuardOptions,
): CopyPasteGuardState {
  const [lastNotice, setLastNotice] = useState<string | null>(null);
  const [sessionBlockedAttempts, setSessionBlockedAttempts] = useState(0);
  const [sessionFocusLosses, setSessionFocusLosses] = useState(0);
  const timerRef = useRef<number | null>(null);
  const lastFocusLossAtRef = useRef<number>(0);
  const onBlockedRef = useRef(onBlockedAttempt);
  onBlockedRef.current = onBlockedAttempt;
  const onFocusLossRef = useRef(options?.onFocusLoss);
  onFocusLossRef.current = options?.onFocusLoss;
  const activeSessionRef = useRef(Boolean(options?.activeSession));
  activeSessionRef.current = Boolean(options?.activeSession);

  const clearNotice = useCallback(() => {
    setLastNotice(null);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const showTimedNotice = useCallback((message: string) => {
    setLastNotice(message);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setLastNotice(null);
      timerRef.current = null;
    }, 4500);
  }, []);

  const triggerBlockNotice = useCallback(
    (actionLabel: string) => {
      setSessionBlockedAttempts((prev) => prev + 1);
      playSound('error');
      showTimedNotice(`${actionLabel} is disabled in LanguaLab to protect assessment integrity.`);
      onBlockedRef.current?.();
    },
    [showTimedNotice],
  );

  const isSilentWritingTarget = (target: EventTarget | null): boolean =>
    target instanceof HTMLElement && target.id === 'student-writing-response';

  const blockClipboardSilently = useCallback(() => {
    setSessionBlockedAttempts((prev) => prev + 1);
    onBlockedRef.current?.();
  }, []);

  useEffect(() => {
    if (role !== 'student') {
      clearNotice();
      setSessionFocusLosses(0);
      return;
    }

    const blockClipboardEvent = (event: ClipboardEvent, label: string) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.type === 'copy' || event.type === 'cut') {
        try {
          event.clipboardData?.setData('text/plain', '');
          window.getSelection()?.removeAllRanges();
        } catch {
          // Ignore browsers that block setData during synthetic events.
        }
      }
      if (isSilentWritingTarget(event.target)) {
        blockClipboardSilently();
        return;
      }
      triggerBlockNotice(label);
    };

    const handleCopy = (e: ClipboardEvent) => blockClipboardEvent(e, 'Copying');
    const handleCut = (e: ClipboardEvent) => blockClipboardEvent(e, 'Cutting');
    const handlePaste = (e: ClipboardEvent) => blockClipboardEvent(e, 'Pasting');

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      if (isSilentWritingTarget(e.target)) {
        return;
      }
      triggerBlockNotice('Context menu copy/paste');
    };

    const handleDrop = (e: DragEvent) => {
      e.preventDefault();
      if (isSilentWritingTarget(e.target)) {
        blockClipboardSilently();
        return;
      }
      triggerBlockNotice('Drag-and-drop text entry');
    };

    const handleDragStart = (e: DragEvent) => {
      e.preventDefault();
    };

    const handleSelectStart = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      e.preventDefault();
    };

    const handleBeforeInput = (e: InputEvent) => {
      if (
        e.inputType === 'insertFromPaste' ||
        e.inputType === 'insertFromPasteAsQuotation' ||
        e.inputType === 'insertFromDrop' ||
        e.inputType === 'insertFromYank' ||
        e.inputType === 'deleteByCut'
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (isSilentWritingTarget(e.target)) {
          blockClipboardSilently();
          return;
        }
        triggerBlockNotice(e.inputType === 'deleteByCut' ? 'Cutting' : 'Pasting');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const code = e.code;
      const isModifier = e.ctrlKey || e.metaKey;
      const isClipboardShortcut =
        (isModifier &&
          (key === 'c' ||
            key === 'v' ||
            key === 'x' ||
            key === 'a' ||
            code === 'KeyC' ||
            code === 'KeyV' ||
            code === 'KeyX' ||
            code === 'KeyA')) ||
        (e.shiftKey && (e.key === 'Insert' || code === 'Insert')) ||
        (e.ctrlKey && (e.key === 'Insert' || code === 'Insert'));

      if (isClipboardShortcut) {
        e.preventDefault();
        e.stopPropagation();
        if (isSilentWritingTarget(e.target)) {
          blockClipboardSilently();
          return;
        }
        const isPaste =
          key === 'v' || code === 'KeyV' || (e.shiftKey && (e.key === 'Insert' || code === 'Insert'));
        triggerBlockNotice(isPaste ? 'Pasting' : 'Copying');
        return;
      }

      const isInspectionOrExport =
        key === 'f12' ||
        code === 'F12' ||
        (isModifier && (key === 'u' || key === 's' || key === 'p' || code === 'KeyU' || code === 'KeyS' || code === 'KeyP')) ||
        (isModifier &&
          e.shiftKey &&
          (key === 'i' ||
            key === 'j' ||
            key === 'c' ||
            key === 'k' ||
            key === 'e' ||
            code === 'KeyI' ||
            code === 'KeyJ' ||
            code === 'KeyC' ||
            code === 'KeyK' ||
            code === 'KeyE')) ||
        (e.metaKey &&
          e.altKey &&
          (key === 'i' ||
            key === 'j' ||
            key === 'c' ||
            key === 'u' ||
            code === 'KeyI' ||
            code === 'KeyJ' ||
            code === 'KeyC' ||
            code === 'KeyU'));

      if (isInspectionOrExport) {
        e.preventDefault();
        e.stopPropagation();
        triggerBlockNotice('Page export and developer inspection');
      }
    };

    const recordFocusLoss = () => {
      if (!activeSessionRef.current) return;
      const now = Date.now();
      if (now - lastFocusLossAtRef.current < 300) return;
      lastFocusLossAtRef.current = now;
      setSessionFocusLosses((prev) => prev + 1);
      playSound('error');
      showTimedNotice('Tab switch detected during an active task. Focus alerts are logged for your teacher.');
      onFocusLossRef.current?.();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        recordFocusLoss();
      }
    };

    const handleWindowBlur = () => {
      if (document.activeElement?.tagName === 'IFRAME') return;
      recordFocusLoss();
    };

    document.addEventListener('copy', handleCopy, true);
    document.addEventListener('cut', handleCut, true);
    document.addEventListener('paste', handlePaste, true);
    document.addEventListener('beforeinput', handleBeforeInput as EventListener, true);
    document.addEventListener('contextmenu', handleContextMenu, true);
    document.addEventListener('drop', handleDrop, true);
    document.addEventListener('dragstart', handleDragStart, true);
    document.addEventListener('selectstart', handleSelectStart, true);
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      document.removeEventListener('copy', handleCopy, true);
      document.removeEventListener('cut', handleCut, true);
      document.removeEventListener('paste', handlePaste, true);
      document.removeEventListener('beforeinput', handleBeforeInput as EventListener, true);
      document.removeEventListener('contextmenu', handleContextMenu, true);
      document.removeEventListener('drop', handleDrop, true);
      document.removeEventListener('dragstart', handleDragStart, true);
      document.removeEventListener('selectstart', handleSelectStart, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [role, clearNotice, triggerBlockNotice, blockClipboardSilently, showTimedNotice]);

  return {
    lastNotice,
    sessionBlockedAttempts,
    sessionFocusLosses,
    clearNotice,
  };
}
