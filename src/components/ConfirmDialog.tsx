import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { playSound } from '../domain/soundFx';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmTone?: 'primary' | 'mistake';
  showCancel?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children: ReactNode;
}

export function ConfirmDialog({
  open,
  title,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmTone = 'primary',
  showCancel = true,
  onConfirm,
  onCancel,
  children,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const handledRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      handledRef.current = false;
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open || dialog.hasAttribute('open')) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      const result = dialog.returnValue;
      dialog.returnValue = '';
      if (handledRef.current) return;
      handledRef.current = true;
      if (result === 'confirm') {
        onConfirm();
      } else {
        onCancel();
      }
    };

    dialog.addEventListener('close', handleClose);

    // Fallback light-dismiss for browsers without HTMLDialogElement.prototype.closedBy (e.g., Safari).
    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const insideContent =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!insideContent) {
        handledRef.current = true;
        if (typeof dialog.close === 'function' && dialog.open) {
          dialog.returnValue = 'cancel';
          dialog.close('cancel');
        } else {
          dialog.removeAttribute('open');
        }
        onCancel();
      }
    };
    const needsClosedByFallback =
      typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype);
    if (needsClosedByFallback) {
      dialog.addEventListener('click', handleBackdropClick);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      if (needsClosedByFallback) {
        dialog.removeEventListener('click', handleBackdropClick);
      }
    };
  }, [onConfirm, onCancel]);

  const closeWithOutcome = (outcome: 'confirm' | 'cancel') => {
    playSound('click');
    const dialog = dialogRef.current;
    handledRef.current = true;
    if (dialog) {
      if (typeof dialog.close === 'function' && dialog.open) {
        dialog.returnValue = outcome;
        dialog.close(outcome);
      } else {
        dialog.removeAttribute('open');
      }
    }
    if (outcome === 'confirm') {
      onConfirm();
    } else {
      onCancel();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault();
        closeWithOutcome('cancel');
      }}
    >
      <h2 id={titleId} style={{ fontSize: '1.35rem', marginBottom: '0.65rem', textTransform: 'uppercase' }}>
        {title}
      </h2>
      <div>{children}</div>
      <div className="dialog-actions">
        {showCancel && (
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            onClick={() => closeWithOutcome('cancel')}
          >
            {cancelLabel}
          </button>
        )}
        <button
          type="button"
          className={`btn ${confirmTone === 'mistake' ? 'btn-mistake' : 'btn-primary'}`}
          autoFocus={!showCancel}
          onClick={() => closeWithOutcome('confirm')}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
