
import PageHeader from "../../layouts/PageHeader";
import { useTranslation } from "react-i18next";

function SalesTeamHeader({ onAddMember }) {
  const { t } = useTranslation();
  return (
    <PageHeader
      title={t("teamUi.Sales Team Management")}
      description={t("teamUi.headerDescription")}
      buttonText={onAddMember ? t("teamUi.Add Team Member") : undefined}
      onButtonClick={onAddMember}
    />
  );
}

export default SalesTeamHeader;
