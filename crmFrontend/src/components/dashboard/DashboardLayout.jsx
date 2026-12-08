
import { useState } from "react";
import { useTranslation } from "react-i18next";

import Sidebar from "./Sidebar";
import Navbar from "./Navbar";

import Leads from "../../pages/Leads";
import SalesTeam from "../../pages/SalesTeam";
import ImportLeads from "../../pages/ImportLeads";
import SalesExecutiveDashboard from "../../pages/SalesExecutiveDashboard";
import FollowUps from "../../pages/FollowUps";

const pageHeadingKeys = {
  Dashboard: "common.dashboard",
  Leads: "common.leads",
  "Import Leads": "common.importLeads",
  "Sales Team": "common.salesTeam",
  "Follow-ups": "navigation.followUps",
};

function DashboardLayout({ user, onLogout }) {
  const { t } = useTranslation();
  const isSalesExecutive = user?.role === "Sales Executive";

  const [activePage, setActivePage] = useState(
    isSalesExecutive ? "Dashboard" : "Leads"
  );

  const isImportPage = activePage === "Import Leads";

  const renderPage = () => {
    switch (activePage) {
      case "Dashboard":
        return isSalesExecutive ? (
          <SalesExecutiveDashboard
            user={user}
            onNavigate={setActivePage}
          />
        ) : null;

      case "Leads":
        return <Leads user={user} />;

      case "Import Leads":
        return <ImportLeads user={user} />;

      case "Sales Team":
        return <SalesTeam />;

      case "Follow-ups":
        return <FollowUps user={user} />;

      default:
        return null;
    }
  };

  return (
    <div
      className={`min-h-screen flex bg-[#F3F0E7] ${
        isImportPage
          ? "max-md:flex-col max-md:[&>aside]:w-full max-md:[&>aside]:min-h-0"
          : ""
      }`}
    >
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        user={user}
      />

      <div
        className={`flex-1 min-w-0 flex flex-col ${
          isImportPage ? "max-md:[&>header]:overflow-x-auto" : ""
        }`}
      >
        <Navbar
          pageTitle={t(pageHeadingKeys[activePage] ?? "app.name")}
          user={user}
          onLogout={onLogout}
        />

        <main
          className={
            isImportPage
              ? "flex-1 p-4 md:p-6"
              : "flex-1 p-6"
          }
        >
          {renderPage()}
        </main>
      </div>
    </div>
  );
}

export default DashboardLayout;
