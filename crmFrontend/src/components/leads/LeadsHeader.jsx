import { useTranslation } from "react-i18next";
import PageHeader from "../../layouts/PageHeader";

function LeadsHeader({ onAddLead, canCreateLead }) {
  const { t } = useTranslation();
  return (
    <PageHeader
      title={t("leads.heading")}
      description={t("leads.description")}
      buttonText={canCreateLead ? t("leads.add") : undefined}
      onButtonClick={onAddLead}
    />
  );
}

export default LeadsHeader;
