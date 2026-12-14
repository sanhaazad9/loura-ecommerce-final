export default function AdminConfirmDialog({
  title,
  message,
  onCancel,
  onConfirm,
  confirmLabel = 'Delete',
}) {
  return (
    <div
      className="admin-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <section
        className="admin-catalog-modal admin-confirm-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="admin-confirm-title"
        aria-describedby="admin-confirm-message"
      >
        <span className="admin-catalog-eyebrow">
          CONFIRM ACTION
        </span>

        <h2 id="admin-confirm-title">{title}</h2>

        <p id="admin-confirm-message">{message}</p>

        <div className="admin-catalog-form-actions">
          <button
            type="button"
            className="admin-catalog-secondary"
            onClick={onCancel}
          >
            Cancel
          </button>

          <button
            type="button"
            className="admin-confirm-danger"
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  )
}