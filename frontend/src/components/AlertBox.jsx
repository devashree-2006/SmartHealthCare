import { AlertTriangleIcon, CheckCircleIcon, CloseIcon } from "./Icons";

export default function AlertBox({
  tone = "info",
  title,
  message,
  onDismiss,
  actionLabel,
  onAction,
  role,
}) {
  if (!message && !title) return null;

  const ariaRole = role || (tone === "danger" ? "alert" : "status");

  return (
    <div className={`cs-alert cs-alert--${tone}`} role={ariaRole}>
      <span className="cs-alert__icon" aria-hidden="true">
        {tone === "success" ? (
          <CheckCircleIcon size={18} />
        ) : (
          <AlertTriangleIcon size={18} />
        )}
      </span>

      <div className="cs-alert__content">
        {title && <strong>{title}</strong>}
        {message && <span>{message}</span>}
      </div>

      <div className="cs-alert__actions">
        {actionLabel && onAction && (
          <button
            type="button"
            className="cs-btn cs-btn--secondary cs-btn--sm"
            onClick={onAction}
          >
            {actionLabel}
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            className="cs-icon-btn cs-icon-btn--sm"
            onClick={onDismiss}
            aria-label="Dismiss message"
          >
            <CloseIcon size={15} />
          </button>
        )}
      </div>
    </div>
  );
}
