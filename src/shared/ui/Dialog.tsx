import { focusDialogControl } from "./focusDialogControl";
import { useEffect, useRef, type ReactNode, type CSSProperties } from "react";

export default function Modal({
  children,
  title,
  onClose,
  className = "",
  style,
  closeOnBackdropClick = true,
  modeless = false,
}: {
  children: ReactNode;
  title: string;
  onClose: () => void;
  className?: string;
  style?: CSSProperties;
  closeOnBackdropClick?: boolean;
  modeless?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const backdropPress = useRef(false);
  useEffect(() => {
    const dialog = ref.current;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    if (!dialog) return;
    if (!dialog.open) {
      if (modeless) dialog.show();
      else dialog.showModal();
    }
    focusDialogControl(dialog);
    return () => {
      // A nested dialog can be opened as the parent unmounts. Closing the
      // parent must not steal focus from the still-open child dialog.
      const activeDialog =
        document.activeElement instanceof HTMLElement
          ? document.activeElement.closest("dialog[open]")
          : null;
      const focusBelongsToThisDialog = !activeDialog || activeDialog === dialog;
      if (dialog.open) dialog.close();
      if (
        focusBelongsToThisDialog &&
        previous?.isConnected &&
        (document.activeElement === document.body ||
          document.activeElement === dialog ||
          dialog.contains(document.activeElement))
      ) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [modeless]);
  return (
    <dialog
      ref={ref}
      style={style}
      className={`modal ${className}`}
      aria-label={title}
      tabIndex={-1}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (modeless && event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          onClose();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
      onPointerDown={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        backdropPress.current =
          event.button === 0 &&
          event.target === event.currentTarget &&
          (event.clientX < box.left ||
            event.clientX > box.right ||
            event.clientY < box.top ||
            event.clientY > box.bottom);
      }}
      onPointerCancel={() => {
        backdropPress.current = false;
      }}
      onClick={(e) => {
        const startedOnBackdrop = backdropPress.current;
        backdropPress.current = false;
        if (
          closeOnBackdropClick &&
          startedOnBackdrop &&
          e.target === e.currentTarget
        ) {
          const box = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < box.left ||
            e.clientX > box.right ||
            e.clientY < box.top ||
            e.clientY > box.bottom
          )
            onClose();
        }
      }}
    >
      {children}
    </dialog>
  );
}
