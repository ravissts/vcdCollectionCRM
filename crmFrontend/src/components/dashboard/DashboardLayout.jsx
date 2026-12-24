
import { Fragment, useEffect, useMemo, useState } from "react";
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
import { getViewPermissions } from "../../services/viewService";
import { getFollowUpPermissions } from "../../services/followUpService";
import { getLeadImportPermission } from "../../services/leadImportService";

const pageHeadingKeys = {
  Dashboard: "common.dashboard",
  Leads: "common.leads",
  "Import Leads": "common.importLeads",
  "Sales Team": "common.salesTeam",
  "Follow-ups": "navigation.followUps",
  "Role & Permissions": "navigation.rolePermissions",
  Materials: "materials.title",
  Quotations: "quotations.title",
  "Salesperson-wise Report": "reports.salespersonReport",
};

export function permittedViewPage(page, access) {
  if (access && ((page === "Dashboard" && !access.dashboard) || (page === "Salesperson-wise Report" && !access.reports))) return "Leads";
  return page;
}

export function dashboardUrlPage(pathname, role) {
  return /^\/dashboard\/?$/i.test(pathname) && ["Team Leader", "Sales Executive"].includes(role) ? "Dashboard" : null;
}

function DashboardLayout({ user, onLogout }) {
  const { t } = useTranslation();
  const isSalesExecutive = user?.role === "Sales Executive";

  const defaultPage = isSalesExecutive ? "Dashboard" : "Leads";
  const [selectedPage, setActivePage] = useState(() => dashboardUrlPage(typeof window === "undefined" ? "" : window.location.pathname, user?.role) || (["Admin", "Team Leader"].includes(user?.role) ? "Dashboard" : defaultPage));
  const [sidebarVisit, setSidebarVisit] = useState(0);
  const [leadStatusFilter, setLeadStatusFilter] = useState("All");
  const [notificationRecord, setNotificationRecord] = useState(null);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [viewAccess, setViewAccess] = useState(null);
  const [followUpAccess, setFollowUpAccess] = useState(null);
  const [importAccess, setImportAccess] = useState(null);
  useEffect(() => {
    let active = true;
    const refresh = () => getLeadImportPermission().then(({ data }) => { if (active) setImportAccess(data?.import === true); }).catch(() => { if (active) setImportAccess(false); });
    refresh(); window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [user?.id, user?._id]);
  useEffect(() => {
    let active = true;
    const refresh = () => getFollowUpPermissions().then(({ data }) => { if (active) setFollowUpAccess(data); }).catch(() => { if (active) setFollowUpAccess(null); });
    refresh(); window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [user?.id, user?._id]);
  useEffect(() => {
    let active = true;
    const refresh = () => getViewPermissions().then(({ data }) => {
      if (active) setViewAccess({ role: data?.role, dashboard: data?.dashboard === true, reports: data?.reports === true });
    }).catch(() => { if (active) setViewAccess({ dashboard: false, reports: false }); });
    refresh();
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [user?.id, user?._id]);
  useEffect(() => {
    if (!mobileNavigationOpen) return undefined;
    const closeOnEscape = (event) => { if (event.key === "Escape") setMobileNavigationOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileNavigationOpen]);
  const navigate = (page) => {
    setMobileNavigationOpen(false); setNotificationRecord(null); setLeadStatusFilter("All");
    if (["Team Leader", "Sales Executive"].includes(viewAccess?.role || user?.role)) {
      const isDashboardUrl = /^\/dashboard\/?$/i.test(window.location.pathname);
      if (page === "Dashboard" && !isDashboardUrl) window.history.pushState({ crmDashboard: true }, "", `/dashboard${window.location.search}${window.location.hash}`);
      else if (page !== "Dashboard" && isDashboardUrl) window.history.pushState(null, "", `/${window.location.search}${window.location.hash}`);
    }
    setActivePage(page);
  };
  useEffect(() => {
    const role = viewAccess?.role || user?.role;
    if (!["Team Leader", "Sales Executive"].includes(role)) return undefined;
    const onPopState = () => setActivePage(dashboardUrlPage(window.location.pathname, role) || "Leads");
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [user?.role, viewAccess?.role]);
  const openLeads = (status) => { navigate("Leads"); setLeadStatusFilter(status); };
  const openNotification = (item) => {
    const page = { lead: "Leads", quotation: "Quotations", followUp: "Follow-ups", user: "Sales Team" }[item.recordType];
    if (!page) throw new Error(t("navigation.recordCannotOpen"));
    navigate(page); setNotificationRecord({ type: item.recordType, id: item.recordId });
  };
  const rolePage = selectedPage === "Role & Permissions" && user?.role !== "Admin" ? defaultPage : selectedPage;
  const activePage = permittedViewPage(rolePage, viewAccess);
  const navigateFromSidebar = (page) => {
    if (page === activePage) setSidebarVisit((visit) => visit + 1);
    navigate(page);
  };
  const currentViewUser = useMemo(() => ({ ...user, role: viewAccess?.role || user?.role }), [user, viewAccess?.role]);

  const useCompactLayout = activePage === "Import Leads" || activePage === "Role & Permissions";

  const renderPage = () => {
    switch (activePage) {
      case "Dashboard":
        if (!viewAccess?.dashboard) return null;
        return currentViewUser.role === "Sales Executive" ? (
          <SalesExecutiveDashboard
            user={currentViewUser}
            onNavigate={navigate}
            onOpenLeads={openLeads}
          />
        ) : currentViewUser.role === "Admin" ? <AdminDashboard onOpenLeads={openLeads} /> : currentViewUser.role === "Team Leader" ? <TeamLeaderDashboard user={currentViewUser} onOpenLeads={openLeads} /> : null;

      case "Leads":
        return <Leads user={user} followUpAccess={followUpAccess} initialStatusFilter={leadStatusFilter} notificationRecord={notificationRecord} />;

      case "Import Leads":
        return importAccess === true ? <ImportLeads canImport /> : null;

      case "Sales Team":
        return <SalesTeam notificationRecord={notificationRecord} />;

      case "Role & Permissions":
        return <RoleManagement />;

      case "Follow-ups":
        return followUpAccess && (followUpAccess.view || followUpAccess.create) ? <FollowUps user={{ ...user, role: followUpAccess.role }} access={followUpAccess} notificationRecord={notificationRecord} /> : null;

      case "Materials":
        return <Materials user={user} />;

      case "Quotations":
        return <Quotations user={user} notificationRecord={notificationRecord} />;

      case "Salesperson-wise Report":
        return viewAccess?.reports ? <SalespersonReport user={currentViewUser} /> : null;

      default:
        return null;
    }
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-[#F3F0E7]">
      {mobileNavigationOpen && <button type="button" aria-label={t("navigation.closeNavigation", { defaultValue: "Close navigation" })} onClick={() => setMobileNavigationOpen(false)} className="fixed inset-0 z-40 bg-black/40 md:hidden" />}
      <div id="dashboard-navigation" className={`fixed inset-y-0 left-0 z-50 w-[250px] transition-transform md:static md:visible md:h-full md:shrink-0 md:translate-x-0 [&>aside]:h-full [&>aside]:min-h-0 [&>aside]:overflow-y-auto ${mobileNavigationOpen ? "visible translate-x-0" : "invisible -translate-x-full"}`}>
        <button type="button" aria-label={t("navigation.closeNavigation", { defaultValue: "Close navigation" })} onClick={() => setMobileNavigationOpen(false)} className="absolute right-2 top-2 z-10 rounded p-2 text-[#D0CEC9] hover:bg-[#302F2D] md:hidden"><X size={20} /></button>
        <Sidebar activePage={activePage} onNavigate={navigateFromSidebar} user={user} viewAccess={viewAccess} followUpAccess={followUpAccess} canImport={importAccess === true} />
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-stretch bg-[#FFFEFA]">
          <button type="button" aria-label={t("navigation.openNavigation", { defaultValue: "Open navigation" })} aria-controls="dashboard-navigation" aria-expanded={mobileNavigationOpen} onClick={() => setMobileNavigationOpen(true)} className="flex w-12 shrink-0 items-center justify-center border-b border-[#E4E0D8] text-[#625F58] hover:bg-[#F3F0E7] md:hidden"><Menu size={20} /></button>
          <div className="min-w-0 flex-1 max-md:overflow-x-auto max-md:[&_[aria-label=Notifications]]:fixed max-md:[&_[aria-label=Notifications]]:right-2 max-md:[&_[aria-label=Notifications]]:top-[72px]">
            <Navbar pageTitle={t(pageHeadingKeys[activePage] ?? "app.name")} user={user} onLogout={onLogout} onOpenNotification={openNotification} />
          </div>
        </div>
        <main className={useCompactLayout ? "min-h-0 min-w-0 flex-1 overflow-auto p-4 md:p-6" : "min-h-0 min-w-0 flex-1 overflow-auto p-6"}>
          <Fragment key={sidebarVisit}>{renderPage()}</Fragment>
        </main>
      </div>
    </div>
  );
}

export default DashboardLayout;
