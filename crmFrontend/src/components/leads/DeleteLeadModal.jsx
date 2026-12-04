
import ConfirmDeleteModal from "../../layouts/ConfirmDeleteModal";

function DeleteLeadModal({ lead, onConfirm, onCancel, loading = false }) {
  if (!lead) return null;

  return (
    <ConfirmDeleteModal
      item={lead}
      title="Delete Lead?"
      description="Are you sure you want to delete this lead? This action cannot be undone."
      itemName={lead.customerName}
      itemId={lead.leadNumber}
      confirmText="Delete Lead"
      onConfirm={onConfirm}
      onCancel={onCancel}
      loading={loading}
    />
  );
}

export default DeleteLeadModal;
