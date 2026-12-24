import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import PageHeader from "../layouts/PageHeader";
import RoleActions from "../components/roles/RoleActions";
import RoleForm, { RoleDetails } from "../components/roles/RoleForm";
import { createRole, getAllRoles, getRole, updateRole, updateRoleStatus } from "../services/roleService";

const actionClass = "rounded-md border border-[#E4E0D8] px-3 py-1.5 text-sm font-medium text-[#555149] enabled:hover:bg-[#F3F0E7] disabled:opacity-50";

export default function RoleManagement() {
  const { t } = useTranslation();
  const [roles, setRoles] = useState(null);
  const [screen, setScreen] = useState(null);
  const [openRoleId, setOpenRoleId] = useState(null);
  const returnFocus = useRef(null);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let current = true;
    getAllRoles()
      .then(({ data }) => { if (current) setRoles(data); })
      .catch((error) => { if (current) setError(error.message); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [reload]);

  useEffect(() => {
    if (!screen && !pending && returnFocus.current) {
      document.getElementById(`role-actions-trigger-${returnFocus.current}`)?.focus();
      returnFocus.current = null;
    }
  }, [screen, pending]);

  function applyRole(role) {
    setRoles((current) => [...current.filter((existing) => existing._id !== role._id), role]
      .sort((first, second) => first.name.localeCompare(second.name)));
  }

  async function openRole(id, mode) {
    setOpenRoleId(null);
    returnFocus.current = id;
    setPending(mode);
    setError("");
    setNotice("");
    try {
      const { data } = await getRole(id);
      setScreen({ mode, role: data });
    } catch (error) {
      setError(error.message);
    } finally {
      setPending("");
    }
  }

  async function handleSave(values) {
    if (pending) return;
    setPending("save");
    setError("");
    try {
      const { data, message } = screen.role ? await updateRole(screen.role._id, values) : await createRole(values);
      applyRole(data);
      setNotice(message);
      setScreen(null);
    } catch (error) {
      setError(error.message);
    } finally {
      setPending("");
    }
  }

  async function handleStatus(role) {
    setOpenRoleId(null);
    returnFocus.current = role._id;
    setPending(role._id);
    setError("");
    setNotice("");
    try {
      const { data, message } = await updateRoleStatus(role._id, !role.isActive);
      applyRole(data);
      setNotice(message);
    } catch (error) {
      setError(error.message);
    } finally {
      setPending("");
    }
  }

  function closeScreen() {
    setScreen(null);
    setError("");
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("navigation.rolePermissions")}
        buttonText={roles && !screen && !pending ? t("roleUi.Add New Role") : undefined}
        onButtonClick={() => {
          setOpenRoleId(null);
          setError("");
          setNotice("");
          setScreen({ mode: "create" });
        }}
      />

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{t("roleUi.messages", { returnObjects: true })[error] || error}</p>}
      {notice && <p role="status" className="rounded-lg border border-[#E4E0D8] bg-[#FFFEFA] px-4 py-3 text-sm text-[#252525]">{t("roleUi.messages", { returnObjects: true })[notice] || notice}</p>}

      {screen?.mode === "view" && <RoleDetails role={screen.role} onBack={closeScreen} />}
      {screen && screen.mode !== "view" && (
        <RoleForm role={screen.role} onSave={handleSave} saving={pending === "save"} onCancel={closeScreen} />
      )}
      {!screen && (
        <section aria-label={t("roleUi.Roles")} className="rounded-xl border border-[#E4E0D8] bg-[#FFFEFA] shadow-sm">
          {loading ? (
            <p role="status" className="p-6 text-sm text-[#858078]">{t("roleUi.loading")}</p>
          ) : !roles ? (
            <div className="p-5">
              <button type="button" className={actionClass} onClick={() => {
                setError("");
                setLoading(true);
                setReload((current) => current + 1);
              }}>
                {t("roleUi.retry")}
              </button>
            </div>
          ) : roles.length === 0 ? (
            <p className="p-6 text-sm text-[#858078]">{t("roleUi.empty")}</p>
          ) : (
            <table className="w-full table-fixed text-left text-sm text-[#252525]">
              <thead className="border-b border-[#E4E0D8] bg-[#F3F0E7] text-xs font-semibold text-[#555149]">
                <tr>
                  <th scope="col" className="rounded-tl-xl px-4 py-3.5 sm:px-6">{t("roleUi.Role Name")}</th>
                  <th scope="col" className="w-32 rounded-tr-xl px-4 py-3.5 text-right sm:w-40 sm:px-6">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E0D8]/70">
                {roles.map((role) => (
                  <tr key={role._id} className="group hover:bg-[#FAF9F6] focus-within:bg-[#FAF9F6] motion-safe:transition-colors">
                    <th id={`role-name-${role._id}`} scope="row"
                      className="px-4 py-3.5 font-semibold [overflow-wrap:anywhere] group-last:rounded-bl-xl sm:px-6 sm:py-4">
                      {role.isSystem ? t(`roles.${role.name}`, { defaultValue: role.name }) : role.name}
                    </th>
                    <td className="px-4 py-3.5 text-right group-last:rounded-br-xl sm:px-6 sm:py-4">
                      <RoleActions role={role} open={openRoleId === role._id} disabled={Boolean(pending)}
                        onToggle={() => setOpenRoleId((current) => current === role._id ? null : role._id)}
                        onClose={() => setOpenRoleId((current) => current === role._id ? null : current)}
                        onView={() => openRole(role._id, "view")} onEdit={() => openRole(role._id, "edit")}
                        onStatus={() => handleStatus(role)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}
