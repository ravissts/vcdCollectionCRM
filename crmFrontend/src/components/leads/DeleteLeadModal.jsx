import { useTranslation } from "react-i18next";
import ConfirmDeleteModal from "../../layouts/ConfirmDeleteModal";

function DeleteLeadModal({ lead, onConfirm, onCancel, loading = false }) {
  const { t } = useTranslation();
  if (!lead) return null;

  return (
    <ConfirmDeleteModal
      item={lead}
      title={t("leads.deleteTitle")}
      description={t("leads.deleteDescription")}
      itemName={lead.customerName}
      itemId={lead.leadNumber}
      confirmText={t("leads.deleteLead")}
      onConfirm={onConfirm}
      onCancel={onCancel}
      cancelText={t("common.cancel")}
      loadingText={t("common.deleting")}
      loading={loading}
    />
  );
}

export default DeleteLeadModal;
