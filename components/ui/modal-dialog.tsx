"use client";

import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import { X } from "lucide-react";
import {
  dialogContentClassName,
  dialogDescriptionClassName,
  dialogHeaderClassName,
  dialogSurfaceClassName,
  dialogTitleClassName,
} from "@/components/ui";

export function ModalDialog({
  open,
  onClose,
  title,
  description,
  headerExtra,
  busy = false,
  isBusy,
  titleId: externalTitleId,
  descriptionId: externalDescriptionId,
  closeLabel = "Close dialog",
  className = "",
  dialogRef: externalDialogRef,
  initialFocusSelector,
  onAfterClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  headerExtra?: ReactNode;
  busy?: boolean;
  isBusy?: () => boolean;
  titleId?: string;
  descriptionId?: string;
  closeLabel?: string;
  className?: string;
  dialogRef?: RefObject<HTMLDialogElement | null>;
  initialFocusSelector?: string;
  onAfterClose?: () => void;
  children: ReactNode;
}) {
  const generatedTitleId = useId();
  const generatedDescriptionId = useId();
  const titleId = externalTitleId ?? generatedTitleId;
  const descriptionId = externalDescriptionId ?? generatedDescriptionId;
  const internalRef = useRef<HTMLDialogElement>(null);
  const dialogRef = externalDialogRef ?? internalRef;
  const wasOpen = useRef(false);

  const checkBusy = () => busy || Boolean(isBusy?.());

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      if (initialFocusSelector) {
        requestAnimationFrame(() =>
          dialog.querySelector<HTMLElement>(initialFocusSelector)?.focus(),
        );
      }
    } else if (!open && dialog.open) {
      dialog.close();
    }
    if (!open && wasOpen.current) {
      onAfterClose?.();
    }
    wasOpen.current = open;
  }, [dialogRef, initialFocusSelector, onAfterClose, open]);

  function requestClose() {
    if (checkBusy()) return;
    dialogRef.current?.close();
    onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClose={onClose}
      onCancel={(event) => {
        if (checkBusy()) event.preventDefault();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) requestClose();
      }}
      className={`${dialogSurfaceClassName} ${className}`.trim()}
    >
      <div className={dialogContentClassName}>
        <div className="flex items-start justify-between gap-3">
          <div className={dialogHeaderClassName}>
            <h2 id={titleId} className={dialogTitleClassName}>
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className={dialogDescriptionClassName}>
                {description}
              </p>
            ) : null}
            {headerExtra}
          </div>
          <button
            type="button"
            onClick={requestClose}
            disabled={busy}
            aria-label={closeLabel}
            className="button-secondary inline-flex size-9 shrink-0 items-center justify-center rounded-md border p-0 disabled:opacity-60"
          >
            <X aria-hidden="true" size={16} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
