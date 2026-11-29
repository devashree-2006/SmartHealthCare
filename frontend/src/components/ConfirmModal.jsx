import Modal from "./Modal";

export default function ConfirmModal({
  open,
  onClose,
  onConfirm,
  eyebrow = "CONFIRM ACTION",
  title = "Confirm Action",
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  loading = false,
}) {
  if (!open) return null;

  const confirmClass =
    tone === "primary" ? "cs-btn cs-btn--primary" : "cs-btn cs-btn--danger-solid";

  return (
    <Modal
      open={open}
      onClose={loading ? undefined : onClose}
      eyebrow={eyebrow}
      title={title}
      size="sm"
    >
      <div className="cs-stack">
        {message && (
          <p style={{ color: "var(--cs-text-secondary)", lineHeight: 1.6 }}>
            {message}
          </p>
        )}
        <div className="cs-modal__actions">
          <button
            type="button"
            className="cs-btn cs-btn--secondary"
            onClick={onClose}
            disabled={loading}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={confirmClass}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
