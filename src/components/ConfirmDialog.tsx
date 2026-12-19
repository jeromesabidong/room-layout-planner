"use client";
import { Modal } from "./Modal";
import { Btn } from "./ui";

export interface ConfirmOptions { title: string; message: string; confirmLabel?: string; danger?: boolean; hideCancel?: boolean }

export function ConfirmDialog({ title, message, confirmLabel = "Continue", danger, hideCancel, onClose }: ConfirmOptions & { onClose: (v: boolean) => void }) {
  return (
    <Modal title={title} onClose={() => onClose(false)}>
      <p className="mb-4 text-[13px] text-muted">{message}</p>
      <div className="flex justify-end gap-2">
        {!hideCancel && <Btn className="flex-none" onClick={() => onClose(false)}>Cancel</Btn>}
        <Btn data-autofocus variant={danger ? "danger" : "active"} className="flex-none" onClick={() => onClose(true)}>{confirmLabel}</Btn>
      </div>
    </Modal>
  );
}
