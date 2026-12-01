// client/src/components/ui/ModalPortal.jsx
// Shared accessible modal portal: escapes ancestor transforms/stacking contexts,
// locks body scroll safely across nested modals, and handles Escape & backdrop clicks.

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

let openModalCount = 0;
let savedBodyOverflow = '';

export default function ModalPortal({
  isOpen,
  onClose,
  children,
  backdropClassName = 'fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto',
  closeOnBackdrop = true,
  closeOnEscape = true,
  disableClose = false,
  ariaLabel,
  ariaLabelledBy,
  role = 'dialog',
}) {
  const backdropRef = useRef(null);
  const mouseDownOnBackdropRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const disableCloseRef = useRef(disableClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    disableCloseRef.current = disableClose;
  }, [disableClose]);

  // Lock body scroll once per open modal stack and restore on close/unmount
  useEffect(() => {
    if (!isOpen) return undefined;

    const previousActiveElement = document.activeElement;

    if (openModalCount === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    openModalCount += 1;

    // Move focus to the dialog wrapper once on open without stealing focus on re-renders
    const el = backdropRef.current;
    if (el && typeof el.focus === 'function') {
      el.focus({ preventScroll: true });
    }

    return () => {
      openModalCount = Math.max(0, openModalCount - 1);
      if (openModalCount === 0) {
        document.body.style.overflow = savedBodyOverflow;
      }
      if (previousActiveElement && typeof previousActiveElement.focus === 'function') {
        try {
          previousActiveElement.focus({ preventScroll: true });
        } catch {
          // Element may have been unmounted
        }
      }
    };
  }, [isOpen]);

  // Single stable Escape listener while modal is open
  useEffect(() => {
    if (!isOpen || !closeOnEscape) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !disableCloseRef.current && typeof onCloseRef.current === 'function') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, closeOnEscape]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const handleBackdropMouseDown = (e) => {
    mouseDownOnBackdropRef.current = e.target === e.currentTarget;
  };

  const handleBackdropClick = (e) => {
    if (
      closeOnBackdrop &&
      !disableClose &&
      mouseDownOnBackdropRef.current &&
      e.target === e.currentTarget &&
      typeof onClose === 'function'
    ) {
      onClose();
    }
    mouseDownOnBackdropRef.current = false;
  };

  return createPortal(
    <div
      ref={backdropRef}
      role={role}
      aria-modal="true"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      tabIndex={-1}
      onMouseDown={handleBackdropMouseDown}
      onClick={handleBackdropClick}
      className={`${backdropClassName} outline-none`}
    >
      {children}
    </div>,
    document.body
  );
}
