import { useEffect, useRef } from "react";
import { ChevronDown, Eye, Pencil, Power } from "lucide-react";
import { useTranslation } from "react-i18next";

const optionClass = "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium text-[#252525] hover:bg-[#F3F0E7] focus-visible:bg-[#E9E1D1] focus-visible:outline-none motion-safe:transition-colors";
const optionIconClass = "size-4 shrink-0 text-[#80683D]";

export default function RoleActions({ role, open, disabled, onToggle, onClose, onView, onEdit, onStatus }) {
  const { t } = useTranslation();
  const container = useRef(null);
  const trigger = useRef(null);
  const optionsId = `role-actions-${role._id}`;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event) => {
      if (!container.current?.contains(event.target)) onClose();
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [open, onClose]);

  return (
    <div ref={container} className="relative inline-block" onBlur={(event) => {
      if (open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) onClose();
    }} onKeyDown={(event) => {
      if (open && event.key === "Escape") {
        event.preventDefault();
        trigger.current?.focus();
        onClose();
      }
    }}>
      <button id={`role-actions-trigger-${role._id}`} ref={trigger} type="button" disabled={disabled} aria-expanded={open}
        aria-controls={open ? optionsId : undefined} aria-describedby={`role-name-${role._id}`}
        onClick={onToggle}
        className="group/actions inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-[#D8C9A9] bg-[#F6EFE1] px-3 text-sm font-semibold text-[#554323] enabled:hover:border-[#B99550] enabled:hover:bg-[#E9E1D1] aria-expanded:border-[#B99550] aria-expanded:bg-[#E9E1D1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B99550] disabled:opacity-50 motion-safe:transition-colors">
        {t("common.actions")}
        <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-[#80683D] group-aria-expanded/actions:rotate-180 motion-safe:transition-transform" />
      </button>
      {open && (
        <div id={optionsId} className="absolute right-0 top-full z-10 mt-1.5 w-40 rounded-xl border border-[#E4E0D8] bg-[#FFFEFA] p-1.5 shadow-lg">
          <button type="button" className={optionClass} onClick={onView}>
            <Eye aria-hidden="true" className={optionIconClass} />
            {t("common.view")}
          </button>
          <button type="button" className={optionClass} onClick={onEdit}>
            <Pencil aria-hidden="true" className={optionIconClass} />
            {t("common.edit")}
          </button>
          {!(role.isSystem && role.name === "Admin" && role.isActive) && (
            <div className="mt-1 border-t border-[#E4E0D8] pt-1">
              <button type="button" className={optionClass} onClick={onStatus}>
                <Power aria-hidden="true" className={optionIconClass} />
                {t(role.isActive ? "roleUi.Deactivate" : "roleUi.Activate")}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
