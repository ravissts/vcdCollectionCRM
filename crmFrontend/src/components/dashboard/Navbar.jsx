
import { Search, Bell, LogOut } from "lucide-react";
import { useTranslation } from "react-i18next";
import NotificationBell from "./NotificationBell";

function Navbar({ pageTitle, user, onLogout, onOpenNotification }) {
  const { t, i18n } = useTranslation();

  return (
    <header className="w-full h-[72px] bg-[#FFFEFA] border-b border-[#E4E0D8] px-7 flex items-center justify-between">

      {/* Page Title */}
      <div>
        <h2 className="text-[20px] font-semibold text-[#252525]">
          {pageTitle ?? t("common.leads")}
        </h2>
        <p className="text-[12px] text-[#858078] mt-0.5">
          {t("navbar.subtitle")}
        </p>
      </div>

      {/* Right Section */}
      <div className="flex items-center gap-5">

        {/* Language Switcher */}
        <div>
          <select
            value={i18n.resolvedLanguage ?? "en"}
            onChange={(event) => i18n.changeLanguage(event.target.value)}
            aria-label={t("navbar.selectLanguage")}
            className="h-[36px] px-3 rounded-lg bg-[#F3F0E7] border border-[#E4E0D8] text-[13px] text-[#252525] outline-none focus:border-[#B99550] cursor-pointer"
          >
            <option value="en" lang="en">English</option>
            <option value="zh-CN" lang="zh-CN">简体中文</option>
            <option value="ja" lang="ja">日本語</option>
          </select>
        </div>

        {/* Search */}
        <div className="relative w-[230px]">
          <Search
            size={17}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#858078]"
          />

          <input
            type="text"
            aria-label={t("common.search")}
            placeholder={t("common.search")}
            className="w-full h-[38px] pl-9 pr-3 rounded-lg bg-[#F3F0E7] border border-[#E4E0D8] text-[13px] text-[#252525] placeholder:text-[#858078] outline-none focus:border-[#B99550]"
          />
        </div>

        {/* Notifications */}
        {["Admin", "Sales Executive"].includes(user?.role) ? <NotificationBell onOpenRecord={onOpenNotification} /> : <button type="button" className="relative w-9 h-9 flex items-center justify-center rounded-lg text-[#625F58]" aria-label={t("navbar.notifications")}><Bell size={19} strokeWidth={1.8} /></button>}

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
              {user?.name || t("roles.Admin")}
            </p>
            <p className="text-[11px] text-[#858078]">
              {user?.role ? t(`roles.${user.role}`, { defaultValue: user.role }) : t("navbar.administrator")}
            </p>
          </div>

          <button
            type="button"
            onClick={onLogout}
            title={t("common.logout")}
            aria-label={t("common.logout")}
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
