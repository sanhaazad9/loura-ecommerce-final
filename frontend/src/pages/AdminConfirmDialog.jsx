import ConfirmDialog from '../components/ConfirmDialog'

export default function AdminConfirmDialog({
  title,
  message,
  onCancel,
  onConfirm,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  busy = false,
  tone = 'danger',
}) {
  return (
    <ConfirmDialog
      eyebrow="CONFIRM ACTION"
      title={title}
      message={message}
      onCancel={onCancel}
      onConfirm={onConfirm}
      confirmLabel={confirmLabel}
      cancelLabel={cancelLabel}
      busy={busy}
      tone={tone}
    />
  )
}
