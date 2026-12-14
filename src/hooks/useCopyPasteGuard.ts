import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppRole } from '../types/domain';

export interface CopyPasteGuardState {
  lastNotice: string | null;
  sessionBlockedAttempts: number;
  clearNotice: () => void;
}

function isTeacherEditableTarget(target: EventTarget | null, role: AppRole): boolean {
  if (role !== 'teacher') return false;
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest('[data-teacher-editor="true"]'));
}

export function useCopyPasteGuard(
  role: AppRole,
  onBlockedAttempt?: () => void,
): CopyPasteGuardState {
  const [lastNotice, setLastNotice] = useState<string | null>(null);
  const [sessionBlockedAttempts, setSessionBlockedAttempts] = useState(0);
  const timerRef = useRef<number | null>(null);
  const onBlockedRef = useRef(onBlockedAttempt);
  onBlockedRef.current = onBlockedAttempt;

  const clearNotice = useCallback(() => {
    setLastNotice(null);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const triggerBlockNotice = useCallback((actionLabel: string) => {
    setSessionBlockedAttempts((prev) => prev + 1);
    setLastNotice(`${actionLabel} is disabled in LanguaLab to protect assessment integrity.`);
    onBlockedRef.current?.();

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setLastNotice(null);
      timerRef.current = null;
    }, 4500);
  }, []);

  useEffect(() => {
    const blockClipboardEvent = (event: ClipboardEvent, label: string) => {
      if (isTeacherEditableTarget(event.target, role)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.type === 'copy' || event.type === 'cut') {
        try {
          event.clipboardData?.setData('text/plain', '');
        } catch {
          // Ignore browsers that block setData during synthetic events.
        }
      }
      triggerBlockNotice(label);
    };

    const handleCopy = (e: ClipboardEvent) => blockClipboardEvent(e, 'Copying');
    const handleCut = (e: ClipboardEvent) => blockClipboardEvent(e, 'Cutting');
    const handlePaste = (e: ClipboardEvent) => blockClipboardEvent(e, 'Pasting');

    const handleContextMenu = (e: MouseEvent) => {
      if (isTeacherEditableTarget(e.target, role)) return;
      e.preventDefault();
      triggerBlockNotice('Context menu copy/paste');
    };

    const handleDrop = (e: DragEvent) => {
      if (isTeacherEditableTarget(e.target, role)) return;
      e.preventDefault();
      triggerBlockNotice('Drag-and-drop text entry');
    };

    const handleDragStart = (e: DragEvent) => {
      if (isTeacherEditableTarget(e.target, role)) return;
      e.preventDefault();
    };

    const handleBeforeInput = (e: InputEvent) => {
      if (isTeacherEditableTarget(e.target, role)) return;
      if (
        e.inputType === 'insertFromPaste' ||
        e.inputType === 'insertFromPasteAsQuotation' ||
        e.inputType === 'insertFromDrop' ||
        e.inputType === 'deleteByCut'
      ) {
        e.preventDefault();
        e.stopPropagation();
        triggerBlockNotice(e.inputType === 'deleteByCut' ? 'Cutting' : 'Pasting');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTeacherEditableTarget(e.target, role)) return;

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
        const isPaste =
          key === 'v' || code === 'KeyV' || (e.shiftKey && (e.key === 'Insert' || code === 'Insert'));
        triggerBlockNotice(isPaste ? 'Pasting' : 'Copying');
      }
    };

    document.addEventListener('copy', handleCopy, true);
    document.addEventListener('cut', handleCut, true);
    document.addEventListener('paste', handlePaste, true);
    document.addEventListener('beforeinput', handleBeforeInput as EventListener, true);
    document.addEventListener('contextmenu', handleContextMenu, true);
    document.addEventListener('drop', handleDrop, true);
    document.addEventListener('dragstart', handleDragStart, true);
    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('copy', handleCopy, true);
      document.removeEventListener('cut', handleCut, true);
      document.removeEventListener('paste', handlePaste, true);
      document.removeEventListener('beforeinput', handleBeforeInput as EventListener, true);
      document.removeEventListener('contextmenu', handleContextMenu, true);
      document.removeEventListener('drop', handleDrop, true);
      document.removeEventListener('dragstart', handleDragStart, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [role, triggerBlockNotice]);

  return {
    lastNotice,
    sessionBlockedAttempts,
    clearNotice,
  };
}
