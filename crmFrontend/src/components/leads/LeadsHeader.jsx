import { useTranslation } from "react-i18next";
import PageHeader from "../../layouts/PageHeader";

function LeadsHeader({ onAddLead, isSalesExecutive }) {
  const { t } = useTranslation();
  return (
    <PageHeader
      title={t("leads.heading")}
      description={t("leads.description")}
      buttonText={isSalesExecutive ? undefined : t("leads.add")}
      onButtonClick={onAddLead}
    />
  );
}

export default LeadsHeader;
