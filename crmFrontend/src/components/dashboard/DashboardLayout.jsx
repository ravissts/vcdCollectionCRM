
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import Sidebar from "./Sidebar";
import Navbar from "./Navbar";

import Leads from "../../pages/Leads";
import SalesTeam from "../../pages/SalesTeam";
import ImportLeads from "../../pages/ImportLeads";
import SalesExecutiveDashboard from "../../pages/SalesExecutiveDashboard";
import AdminDashboard from "../../pages/AdminDashboard";
import TeamLeaderDashboard from "../../pages/TeamLeaderDashboard";
import FollowUps from "../../pages/FollowUps";
import RoleManagement from "../../pages/RoleManagement";
import Materials from "../../pages/Materials";
import Quotations from "../../pages/Quotations";
import SalespersonReport from "../../pages/SalespersonReport";

const pageHeadingKeys = {
  Dashboard: "common.dashboard",
  Leads: "common.leads",
  "Import Leads": "common.importLeads",
  "Sales Team": "common.salesTeam",
  "Follow-ups": "navigation.followUps",
  "Role & Permissions": "Role & Permissions",
  Materials: "materials.title",
  Quotations: "quotations.title",
  "Salesperson-wise Report": "reports.salespersonReport",
};

function DashboardLayout({ user, onLogout }) {
  const { t } = useTranslation();
  const isSalesExecutive = user?.role === "Sales Executive";

  const defaultPage = isSalesExecutive ? "Dashboard" : "Leads";
  const [selectedPage, setActivePage] = useState(user?.role === "Admin" ? "Dashboard" : defaultPage);
  const [leadStatusFilter, setLeadStatusFilter] = useState("All");
  const [notificationRecord, setNotificationRecord] = useState(null);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  useEffect(() => {
    if (!mobileNavigationOpen) return undefined;
    const closeOnEscape = (event) => { if (event.key === "Escape") setMobileNavigationOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileNavigationOpen]);
  const navigate = (page) => { setMobileNavigationOpen(false); setNotificationRecord(null); setLeadStatusFilter("All"); setActivePage(page); };
  const openLeads = (status) => { setNotificationRecord(null); setLeadStatusFilter(status); setActivePage("Leads"); };
  const openNotification = (item) => {
    const page = { lead: "Leads", quotation: "Quotations", followUp: "Follow-ups", user: "Sales Team" }[item.recordType];
    if (!page) throw new Error("This record cannot be opened.");
    setLeadStatusFilter("All"); setNotificationRecord({ type: item.recordType, id: item.recordId }); setActivePage(page);
  };
  const activePage = selectedPage === "Role & Permissions" && user?.role !== "Admin" ? defaultPage : selectedPage;

  const useCompactLayout = activePage === "Import Leads" || activePage === "Role & Permissions";

  const renderPage = () => {
    switch (activePage) {
      case "Dashboard":
        return isSalesExecutive ? (
          <SalesExecutiveDashboard
            user={user}
            onNavigate={navigate}
            onOpenLeads={openLeads}
          />
        ) : user?.role === "Admin" ? <AdminDashboard onOpenLeads={openLeads} /> : user?.role === "Team Leader" ? <TeamLeaderDashboard onOpenLeads={openLeads} /> : null;

      case "Leads":
        return <Leads user={user} initialStatusFilter={leadStatusFilter} notificationRecord={notificationRecord} />;

      case "Import Leads":
        return <ImportLeads user={user} />;

      case "Sales Team":
        return <SalesTeam notificationRecord={notificationRecord} />;

      case "Role & Permissions":
        return <RoleManagement />;

      case "Follow-ups":
        return <FollowUps user={user} notificationRecord={notificationRecord} />;

      case "Materials":
        return <Materials user={user} />;

      case "Quotations":
        return <Quotations user={user} notificationRecord={notificationRecord} />;

      case "Salesperson-wise Report":
        return <SalespersonReport user={user} />;

      default:
        return null;
    }
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-[#F3F0E7]">
      {mobileNavigationOpen && <button type="button" aria-label="Close navigation" onClick={() => setMobileNavigationOpen(false)} className="fixed inset-0 z-40 bg-black/40 md:hidden" />}
      <div id="dashboard-navigation" className={`fixed inset-y-0 left-0 z-50 w-[250px] transition-transform md:static md:visible md:h-full md:shrink-0 md:translate-x-0 [&>aside]:h-full [&>aside]:min-h-0 [&>aside]:overflow-y-auto ${mobileNavigationOpen ? "visible translate-x-0" : "invisible -translate-x-full"}`}>
        <button type="button" aria-label="Close navigation" onClick={() => setMobileNavigationOpen(false)} className="absolute right-2 top-2 z-10 rounded p-2 text-[#D0CEC9] hover:bg-[#302F2D] md:hidden"><X size={20} /></button>
        <Sidebar activePage={activePage} onNavigate={navigate} user={user} />
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-stretch bg-[#FFFEFA]">
          <button type="button" aria-label="Open navigation" aria-controls="dashboard-navigation" aria-expanded={mobileNavigationOpen} onClick={() => setMobileNavigationOpen(true)} className="flex w-12 shrink-0 items-center justify-center border-b border-[#E4E0D8] text-[#625F58] hover:bg-[#F3F0E7] md:hidden"><Menu size={20} /></button>
          <div className="min-w-0 flex-1 max-md:overflow-x-auto max-md:[&_[aria-label=Notifications]]:fixed max-md:[&_[aria-label=Notifications]]:right-2 max-md:[&_[aria-label=Notifications]]:top-[72px]">
            <Navbar pageTitle={t(pageHeadingKeys[activePage] ?? "app.name")} user={user} onLogout={onLogout} onOpenNotification={openNotification} />
          </div>
        </div>
        <main className={useCompactLayout ? "min-h-0 min-w-0 flex-1 overflow-auto p-4 md:p-6" : "min-h-0 min-w-0 flex-1 overflow-auto p-6"}>
          {renderPage()}
        </main>
      </div>
    </div>
  );
}

export default DashboardLayout;
