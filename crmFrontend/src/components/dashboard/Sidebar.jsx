
import {
  LayoutDashboard,
  Users,
  Upload,
  ClipboardList,
  FileText,
  ShieldCheck,
  Package,
  BarChart3,
  ChevronDown,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import brandLogo from "../../assets/italian-bagga-transparent.png";

function Sidebar({
  activePage = "Leads",
  onNavigate,
  user,
}) {
  const { t } = useTranslation();
  const isSalesExecutive = user?.role === "Sales Executive";
  const [reportsOpen, setReportsOpen] = useState(false);

  const salesItems = isSalesExecutive
    ? [
        {
          name: "My Leads",
          labelKey: "navigation.myLeads",
          page: "Leads",
          icon: Users,
        },
      ]
    : [
        {
          name: "Leads",
          labelKey: "common.leads",
          page: "Leads",
          icon: Users,
        },
        {
          name: "Import Leads",
          labelKey: "common.importLeads",
          page: "Import Leads",
          icon: Upload,
        },
        {
          name: "Sales Team",
          labelKey: "common.salesTeam",
          page: "Sales Team",
          icon: Users,
        },
      ];

  const comingNextItems = isSalesExecutive
    ? [
        {
          name: "Follow-ups",
          labelKey: "navigation.followUps",
          page: "Follow-ups",
          icon: ClipboardList,
        },
        {
          name: "Quotations",
          labelKey: "navigation.quotations",
          page: "Quotations",
          icon: FileText,
        },
      ]
    : [
        {
          name: "Dashboard",
          labelKey: "common.dashboard",
          page: ["Admin", "Team Leader"].includes(user?.role) ? "Dashboard" : undefined,
          icon: LayoutDashboard,
        },
        {
          name: "Follow-ups",
          labelKey: "navigation.followUps",
          page: "Follow-ups",
          icon: ClipboardList,
        },
        {
          name: "Quotations",
          labelKey: "navigation.quotations",
          page: "Quotations",
          icon: FileText,
        },
      ];

  const renderMenuItem = (item, disabled = false) => {
    const Icon = item.icon;
    const page = item.page || item.name;
    const isActive = activePage === page;

    return (
      <button
        key={item.name}
        type="button"
        disabled={disabled}
        onClick={() => onNavigate?.(page)}
        className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg text-[14px] font-medium transition-all duration-200
          ${
            isActive
              ? "bg-[#302F2D] text-[#FFFFFF] border-l-[3px] border-[#B99550]"
              : disabled
              ? "text-[#77736D] cursor-not-allowed"
              : "text-[#D0CEC9] hover:bg-[#252421] hover:text-white"
          }`}
      >
        <Icon size={18} strokeWidth={1.8} />
        <span>{t(item.labelKey)}</span>
      </button>
    );
  };

  return (
    <aside className="w-[250px] min-w-[250px] min-h-screen bg-[#12110F] text-white flex flex-col px-3 py-5">

      {/* Brand */}
      <div className="flex items-center gap-3 px-2 mb-10">
        <img src={brandLogo} alt="Italian Bagga by VCD Collections" className="h-16 w-20 shrink-0 object-contain" />

        <div>
          <h1 className="text-[18px] font-bold tracking-tight text-white">
            {t("app.name")}
          </h1>
          <p className="text-[10px] text-[#858078]">
            {t("navigation.salesManagement")}
          </p>
        </div>
      </div>

      {/* Sales */}
      <div className="mb-8">
        <p className="text-[11px] font-semibold tracking-[1.2px] text-[#858078] px-3 mb-3">
          {t("navigation.sales")}
        </p>

        <div className="space-y-1">
          {(isSalesExecutive || user?.role === "Admin") && renderMenuItem({
            name: "Dashboard",
            labelKey: "common.dashboard",
            page: "Dashboard",
            icon: LayoutDashboard,
          })}

          {salesItems.map((item) => renderMenuItem(item))}
          {user?.role === "Admin" && renderMenuItem({
            name: "Role & Permissions",
            labelKey: "Role & Permissions",
            icon: ShieldCheck,
          })}
        </div>
      </div>

      {/* Workspace */}
      <div>
        <p className="text-[11px] font-semibold tracking-[1.2px] text-[#858078] px-3 mb-3">
          {t("navigation.workspace")}
        </p>

        <div className="space-y-1">
          {["Admin", "Team Leader", "Sales Executive"].includes(user?.role) && renderMenuItem({
            name: "Materials",
            labelKey: "materials.navigation",
            page: "Materials",
            icon: Package,
          })}
          {comingNextItems.filter((item) => user?.role !== "Admin" || item.name !== "Dashboard").map((item) =>
            renderMenuItem(item, !item.page)
          )}
          {["Admin", "Team Leader", "Sales Executive"].includes(user?.role) && <>
            <button type="button" aria-expanded={reportsOpen} aria-controls="reports-menu" onClick={() => setReportsOpen((open) => !open)} className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-[14px] font-medium text-[#D0CEC9] hover:bg-[#252421] hover:text-white">
              <BarChart3 size={18} strokeWidth={1.8} /><span className="flex-1 text-left">{t("reports.menu")}</span><ChevronDown size={16} className={reportsOpen ? "rotate-180" : ""} />
            </button>
            {reportsOpen && <div id="reports-menu" className="ml-6 border-l border-[#45413B] pl-2"><button type="button" onClick={() => onNavigate?.("Salesperson-wise Report")} className={`w-full rounded-lg px-3 py-2 text-left text-sm ${activePage === "Salesperson-wise Report" ? "bg-[#302F2D] text-white" : "text-[#D0CEC9] hover:bg-[#252421] hover:text-white"}`}>{t("reports.salespersonReport")}</button></div>}
          </>}
        </div>
      </div>

      {/* Bottom */}
      <div className="mt-auto border-t border-[#302F2D] pt-4 px-3">
        <p className="text-[11px] text-[#77736D]">
          {t("navigation.copyright", { appName: t("app.name"), year: 2026 })}
        </p>
      </div>

    </aside>
  );
}

export default Sidebar;
