import { useTranslation } from "react-i18next";
function SalesTeamView({ user, onClose, onEdit }) {
  const { t, i18n } = useTranslation();
  if (!user) return null;

  const detailSections = [
    {
      title: "Employee Information",
      fields: [
        ["Employee Name", user.name],
        ["Email Address", user.email],
        ["Mobile Number", user.mobile],
        ["Department", user.department],
      ],
    },
    {
      title: "Role & Status",
      fields: [
        ["Role", user.role ? t(`roles.${user.role}`, { defaultValue: user.role }) : user.role],
        ["Account Status", t(user.isActive ? "teamUi.Active" : "teamUi.Inactive")],
        [
          "Joined Date",
          user.createdAt
            ? new Date(user.createdAt).toLocaleDateString(i18n.resolvedLanguage || "en")
            : "-",
        ],
      ],
    },
  ];

  return (
    <div className="bg-white border border-[#E4E0D8] rounded-xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-[#E4E0D8]">
        <div>
          <h2 className="text-lg font-semibold text-[#252525]">
            {t("teamUi.Team Member Details")}
          </h2>

          <p className="text-sm text-[#858078] mt-1">
            {user.name || t("teamUi.Employee Information")}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="text-sm text-[#858078] hover:text-[#252525]"
        >
          {t("common.close")}
        </button>
      </div>

      {/* Details */}
      <div className="p-6 space-y-7">
        {detailSections.map((section) => (
          <section key={section.title}>
            <h3 className="text-sm font-semibold text-[#252525] mb-4">
              {t(`teamUi.${section.title}`)}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {section.fields.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <p className="text-xs font-medium text-[#858078] mb-1.5">
                    {t(`teamUi.${label}`)}
                  </p>

                  <p className="text-sm text-[#252525] break-words whitespace-pre-wrap">
                    {value || "-"}
                  </p>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* Footer */}
      <div className="flex justify-end gap-3 px-6 py-4 border-t border-[#E4E0D8] bg-[#FAF9F6]">
        <button
          type="button"
          onClick={onClose}
          className="px-5 py-2.5 text-sm font-medium text-[#555149] border border-[#E4E0D8] rounded-lg hover:bg-[#F3F0E7]"
        >
          {t("common.close")}
        </button>

        {onEdit && <button
          type="button"
          onClick={() => onEdit?.(user)}
          className="px-5 py-2.5 text-sm font-medium text-white bg-[#24231F] rounded-lg hover:bg-[#302F2D]"
        >
          {t("teamUi.Edit Member")}
        </button>}
      </div>
    </div>
  );
}

export default SalesTeamView;
