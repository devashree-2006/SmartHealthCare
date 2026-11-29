import { useEffect, useId } from "react";
import { CloseIcon } from "./Icons";

export default function Modal({
  open,
  onClose,
  eyebrow,
  title,
  subtitle,
  titleId,
  size = "md",
  className = "",
  children,
}) {
  const generatedId = useId();
  const resolvedTitleId = titleId || (title ? `cs-modal-title-${generatedId}` : undefined);

  useEffect(() => {
    if (!open || !onClose) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`cs-modal-backdrop ${className}`}
      onClick={(event) => {
        if (event.target === event.currentTarget && onClose) {
          onClose();
        }
      }}
    >
      <div
        className={`cs-modal cs-modal--${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={resolvedTitleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="cs-modal__header">
          <div>
            {eyebrow && <p className="cs-eyebrow">{eyebrow}</p>}
            {title && <h2 id={resolvedTitleId}>{title}</h2>}
            {subtitle && <p className="cs-modal__subtitle">{subtitle}</p>}
          </div>
          {onClose && (
            <button
              type="button"
              className="cs-modal__close"
              onClick={onClose}
              aria-label="Close modal"
            >
              <CloseIcon size={18} />
            </button>
          )}
        </div>

        <div className="cs-modal__body">{children}</div>
      </div>
    </div>
  );
}
