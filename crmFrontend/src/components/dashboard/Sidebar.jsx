
import {
  LayoutDashboard,
  Users,
  Upload,
  ClipboardList,
  FileText,
} from "lucide-react";

function Sidebar({
  activePage = "Leads",
  onNavigate,
  user,
}) {
  const isSalesExecutive = user?.role === "Sales Executive";

  const salesItems = isSalesExecutive
    ? [
        {
          name: "My Leads",
          page: "Leads",
          icon: Users,
        },
      ]
    : [
        {
          name: "Leads",
          page: "Leads",
          icon: Users,
        },
        {
          name: "Import Leads",
          page: "Import Leads",
          icon: Upload,
        },
        {
          name: "Sales Team",
          page: "Sales Team",
          icon: Users,
        },
      ];

  const comingNextItems = isSalesExecutive
    ? [
        {
          name: "Follow-ups",
          icon: ClipboardList,
        },
        {
          name: "Quotations",
          icon: FileText,
        },
      ]
    : [
        {
          name: "Dashboard",
          icon: LayoutDashboard,
        },
        {
          name: "Follow-ups",
          icon: ClipboardList,
        },
        {
          name: "Quotations",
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
        <span>{item.name}</span>
      </button>
    );
  };

  return (
    <aside className="w-[250px] min-w-[250px] min-h-screen bg-[#12110F] text-white flex flex-col px-3 py-5">

      {/* Brand */}
      <div className="flex items-center gap-3 px-2 mb-10">
        <div className="w-9 h-9 rounded-lg bg-[#B99550] flex items-center justify-center text-[#24231F] font-bold text-lg">
          I
        </div>

        <div>
          <h1 className="text-[18px] font-bold tracking-tight text-white">
            Interior CRM
          </h1>
          <p className="text-[10px] text-[#858078]">
            Sales Management
          </p>
        </div>
      </div>

      {/* Sales */}
      <div className="mb-8">
        <p className="text-[11px] font-semibold tracking-[1.2px] text-[#858078] px-3 mb-3">
          SALES
        </p>

        <div className="space-y-1">
          {isSalesExecutive && renderMenuItem({
            name: "Dashboard",
            page: "Dashboard",
            icon: LayoutDashboard,
          })}

          {salesItems.map((item) => renderMenuItem(item))}
        </div>
      </div>

      {/* Coming Next */}
      <div>
        <p className="text-[11px] font-semibold tracking-[1.2px] text-[#858078] px-3 mb-3">
          COMING NEXT
        </p>

        <div className="space-y-1">
          {comingNextItems.map((item) =>
            renderMenuItem(item, true)
          )}
        </div>
      </div>

      {/* Bottom */}
      <div className="mt-auto border-t border-[#302F2D] pt-4 px-3">
        <p className="text-[11px] text-[#77736D]">
          Interior CRM © 2026
        </p>
      </div>

    </aside>
  );
}

export default Sidebar;
