
import PageHeader from "../../layouts/PageHeader";

function SalesTeamHeader({ onAddMember }) {
  return (
    <PageHeader
      title="Sales Team Management"
      description="Manage and track your team members."
      buttonText="Add Team Member"
      onButtonClick={onAddMember}
    />
  );
}

export default SalesTeamHeader;
