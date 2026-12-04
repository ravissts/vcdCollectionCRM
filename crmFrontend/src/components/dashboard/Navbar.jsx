
import { Search, Bell, LogOut, ChevronDown } from "lucide-react";

function Navbar({ activePage = "Leads", user, onLogout }) {
  return (
    <header className="w-full h-[72px] bg-[#FFFEFA] border-b border-[#E4E0D8] px-7 flex items-center justify-between">

      {/* Page Title */}
      <div>
        <h2 className="text-[20px] font-semibold text-[#252525]">
          {activePage}
        </h2>
        <p className="text-[12px] text-[#858078] mt-0.5">
          Interior Sales & Lead Management
        </p>
      </div>

      {/* Right Section */}
      <div className="flex items-center gap-5">

        {/* Search */}
        <div className="relative w-[230px]">
          <Search
            size={17}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#858078]"
          />

          <input
            type="text"
            placeholder="Search anything..."
            className="w-full h-[38px] pl-9 pr-3 rounded-lg bg-[#F3F0E7] border border-[#E4E0D8] text-[13px] text-[#252525] placeholder:text-[#858078] outline-none focus:border-[#B99550]"
          />
        </div>

        {/* Notifications */}
        <button
          type="button"
          className="relative w-9 h-9 flex items-center justify-center rounded-lg text-[#625F58] hover:bg-[#F3F0E7] transition"
          aria-label="Notifications"
        >
          <Bell size={19} strokeWidth={1.8} />
          <span className="absolute top-[6px] right-[6px] w-2 h-2 rounded-full bg-[#B99550] border border-white"></span>
        </button>

        {/* Divider */}
        <div className="h-9 w-px bg-[#E4E0D8]"></div>

        {/* User Profile */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-[#E9E1D1] flex items-center justify-center text-[#8A6B35]">
            <span className="text-sm font-semibold">
              {user?.name?.charAt(0)?.toUpperCase() || "A"}
            </span>
          </div>

          <div className="min-w-[100px]">
            <p className="text-[13px] font-semibold text-[#252525]">
              {user?.name || "Admin"}
            </p>
            <p className="text-[11px] text-[#858078]">
              {user?.role || "Administrator"}
            </p>
          </div>

          <button
            type="button"
            onClick={onLogout}
            title="Logout"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#858078] hover:bg-[#F3F0E7] hover:text-[#252525] transition"
          >
            <LogOut size={17} />
          </button>
        </div>

      </div>
    </header>
  );
}

export default Navbar;
