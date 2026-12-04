
import PageHeader from "../../layouts/PageHeader";

function LeadsHeader({ onAddLead }) {
  return (
    <PageHeader
      title="Leads Management"
      description="Manage and track all your leads."
      buttonText="Add Lead"
      onButtonClick={onAddLead}
    />
  );
}

export default LeadsHeader;
