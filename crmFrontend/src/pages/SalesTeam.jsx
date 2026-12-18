
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import SalesTeamHeader from "../components/salesTeam/SalesTeamHeader";
import SalesTeamTable from "../components/salesTeam/SalesTeamTable";
import SalesTeamForm from "../components/salesTeam/SalesTeamForm";
import SalesTeamView from "../components/salesTeam/SalesTeamView";
import AdminMemberDrawer from "../components/salesTeam/AdminMemberDrawer";
import TeamLeaderMemberView from "../components/salesTeam/TeamLeaderMemberView";
import ConfirmDeleteModal from "../layouts/ConfirmDeleteModal";

import {
  getAllUsers,
  getSingleUser,
  createUser,
  updateUser,
  deleteUser,
  updateUserStatus,
  getUserManagementPermissions,
} from "../services/userService";

function SalesTeam({ notificationRecord }) {
  const { t } = useTranslation();
  const [users, setUsers] = useState([]);

  const [showForm, setShowForm] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [viewUser, setViewUser] = useState(null);
  const [showFullMember, setShowFullMember] = useState(false);
  const [deleteUserData, setDeleteUserData] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);
  const [error, setError] = useState("");
  const [canManageUsers, setCanManageUsers] = useState(false);

  // Logged-in User
  const loggedInUser = JSON.parse(
    sessionStorage.getItem("user") || "null"
  );

  // Search and Filter States
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  // Fetch Team Members
  const fetchUsers = async () => {
    try {
      setError("");
      setLoading(true);

      const response = await getAllUsers();
      setUsers(response.data || []);
    } catch (error) {
      setError(error.message || "Unable to fetch team members.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    let active = true;
    const refresh = () => getUserManagementPermissions()
      .then(({ data }) => { if (active) setCanManageUsers(data?.manage === true); })
      .catch(() => { if (active) setCanManageUsers(false); });
    refresh();
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [loggedInUser?.id, loggedInUser?._id]);

  useEffect(() => {
    if (notificationRecord?.type !== "user") return undefined;
    let active = true;
    getSingleUser(notificationRecord.id).then(({ data }) => { if (active) setViewUser(data); }).catch((err) => { if (active) setError(err.message || "Unable to load team member."); });
    return () => { active = false; };
  }, [notificationRecord]);

  // Summary Counts
  const totalMembers = users.length;
  const activeMembers = users.filter((user) => user.isActive).length;
  const inactiveMembers = users.filter((user) => !user.isActive).length;
  const salesExecutives = users.filter(
    (user) => user.role === "Sales Executive"
  ).length;

  const summaryCards = [
    { title: "Total Members", count: totalMembers },
    { title: "Active", count: activeMembers },
    { title: "Inactive", count: inactiveMembers },
    { title: "Sales Executives", count: salesExecutives },
  ];

  // Search and Filter Logic
  const filteredUsers = users.filter((user) => {
    const search = searchTerm.toLowerCase().trim();

    const matchesSearch =
      user.name?.toLowerCase().includes(search) ||
      user.email?.toLowerCase().includes(search) ||
      user.mobile?.toLowerCase().includes(search);

    const matchesRole =
      roleFilter === "All" || user.role === roleFilter;

    const matchesStatus =
      statusFilter === "All" ||
      (statusFilter === "Active" && user.isActive) ||
      (statusFilter === "Inactive" && !user.isActive);

    return matchesSearch && matchesRole && matchesStatus;
  });

  // Add Member
  const handleAddMember = () => {
    if (!canManageUsers) return;
    setSelectedUser(null);
    setShowForm(true);
    setError("");
  };

  // Create / Update Member
  const handleSubmitMember = async (formData) => {
    if (!canManageUsers) return;
    try {
      setSaving(true);
      setError("");

      if (selectedUser) {
        await updateUser(selectedUser._id, formData);
      } else {
        await createUser(formData);
      }

      await fetchUsers();

      setShowForm(false);
      setSelectedUser(null);
    } catch (error) {
      setError(error.message || "Unable to save team member.");
    } finally {
      setSaving(false);
    }
  };

  // View Member
  const handleViewMember = (user) => {
    setShowFullMember(false);
    setViewUser(user);
  };

  // Edit Member
  const handleEditMember = (user) => {
    if (!canManageUsers) return;
    setViewUser(null);
    setShowFullMember(false);
    setSelectedUser(user);
    setShowForm(true);
    setError("");
  };

  // Toggle Active / Inactive Status
  const handleToggleStatus = async (user) => {
    if (!canManageUsers) return;
    const loggedInId = loggedInUser?.id || loggedInUser?._id;

    if (user._id === loggedInId) {
      setError("You cannot change your own account status.");
      return;
    }

    try {
      setUpdatingStatusId(user._id);
      setError("");

      const newStatus = !user.isActive;

      await updateUserStatus(user._id, newStatus);

      setUsers((prevUsers) =>
        prevUsers.map((item) =>
          item._id === user._id
            ? { ...item, isActive: newStatus }
            : item
        )
      );
    } catch (error) {
      setError(error.message || "Unable to update member status.");
    } finally {
      setUpdatingStatusId(null);
    }
  };

  // Delete Member
  const handleDeleteMember = async () => {
    if (!deleteUserData || !canManageUsers) return;

    try {
      setDeleting(true);
      setError("");

      await deleteUser(deleteUserData._id);

      setDeleteUserData(null);

      if (viewUser?._id === deleteUserData._id) {
        setViewUser(null);
      }

      await fetchUsers();
    } catch (error) {
      setError(error.message || "Unable to delete team member.");
    } finally {
      setDeleting(false);
    }
  };

  const roleOptions = [
    "All",
    "Admin",
    "Team Leader",
    "Sales Executive",
  ];

  return (
    <div className="space-y-4">
      {!showForm && (!viewUser || (loggedInUser?.role === "Admin" && !showFullMember)) && (
        <SalesTeamHeader onAddMember={canManageUsers ? handleAddMember : undefined} />
      )}

      {error && (
        <div className="rounded-lg border border-[#E4E0D8] bg-white px-4 py-3 text-sm text-[#252525]">
          {t("teamUi.messages", { returnObjects: true })[error] || error}
        </div>
      )}

      {!showForm && (!viewUser || (loggedInUser?.role === "Admin" && !showFullMember)) && (
        <>
          {/* Compact Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            {summaryCards.map((card) => (
              <div
                key={card.title}
                className="bg-white border border-[#E4E0D8] rounded-lg px-4 py-3"
              >
                <h3 className="text-xl font-semibold text-[#252525]">
                  {loading ? "—" : card.count}
                </h3>

                <p className="text-xs text-[#858078] mt-1">
                  {t(`teamUi.${card.title}`)}
                </p>
              </div>
            ))}
          </div>

          {/* Compact Search and Filters */}
          <div className="bg-white border border-[#E4E0D8] rounded-lg px-3 py-2.5">
            <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
              {/* Role Filter Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {roleOptions.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setRoleFilter(role)}
                    className={`px-3 py-1.5 rounded-full border text-xs font-medium whitespace-nowrap transition-colors ${
                      roleFilter === role
                        ? "bg-[#E9E1D1] border-[#A1844B] text-[#252525]"
                        : "bg-white border-[#E4E0D8] text-[#858078] hover:bg-[#FAF9F6]"
                    }`}
                  >
                    {role === "All" ? t("teamUi.All") : t(`roles.${role}`, { defaultValue: role })}
                  </button>
                ))}
              </div>

              {/* Search and Status */}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t("teamUi.search")}
                  className="w-full sm:w-52 px-3 py-2 text-xs text-[#252525] bg-white border border-[#E4E0D8] rounded-lg outline-none focus:border-[#B99550]"
                />

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full sm:w-36 px-3 py-2 text-xs text-[#555149] bg-white border border-[#E4E0D8] rounded-lg outline-none focus:border-[#B99550]"
                >
                  <option value="All">{t("teamUi.All Status")}</option>
                  <option value="Active">{t("teamUi.Active")}</option>
                  <option value="Inactive">{t("teamUi.Inactive")}</option>
                </select>

                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    setRoleFilter("All");
                    setStatusFilter("All");
                  }}
                  className="px-3 py-2 text-xs font-medium text-[#80683D] border border-[#E4E0D8] rounded-lg hover:bg-[#FAF9F6] whitespace-nowrap"
                >
                  {t("common.clear")}
                </button>
              </div>
            </div>

            <div className="mt-2.5 pt-2 border-t border-[#E4E0D8]">
              <p className="text-xs text-[#858078]">
                {t("teamUi.showing", { shown: filteredUsers.length, total: users.length })}
              </p>
            </div>
          </div>

          {/* Team Members Table */}
          {loading ? (
            <div className="rounded-lg border border-[#E4E0D8] bg-white p-6 text-center text-sm text-[#858078]">
              {t("teamUi.loadingTeam")}
            </div>
          ) : (
            <SalesTeamTable
              users={filteredUsers}
              onView={handleViewMember}
              onEdit={canManageUsers ? handleEditMember : undefined}
              onDelete={canManageUsers ? setDeleteUserData : undefined}
              onToggleStatus={canManageUsers ? handleToggleStatus : undefined}
              updatingStatusId={updatingStatusId}
              loggedInUserId={loggedInUser?.id || loggedInUser?._id}
              teamLeaderRowNavigation={loggedInUser?.role === "Team Leader"}
              adminRowNavigation={loggedInUser?.role === "Admin"}
            />
          )}
        </>
      )}

      {showForm && canManageUsers && (
        <SalesTeamForm
          users={users}
          key={selectedUser?._id || "new-member"}
          initialData={selectedUser}
          canAssignTeamLeader={loggedInUser?.role === "Admin"}
          teamLeaders={users.filter((user) => user.role === "Team Leader" && (user.isActive || user._id === (selectedUser?.teamLeader?._id || selectedUser?.teamLeader)))}
          onSubmit={handleSubmitMember}
          onCancel={() => {
            setShowForm(false);
            setSelectedUser(null);
          }}
          saving={saving}
        />
      )}

      {viewUser && loggedInUser?.role === "Admin" && !showFullMember && <AdminMemberDrawer
        key={viewUser._id}
        userId={viewUser._id}
        users={users}
        onClose={() => setViewUser(null)}
        onView={(member) => { setViewUser(member); setShowFullMember(true); }}
        onEdit={canManageUsers ? handleEditMember : undefined}
        onDelete={canManageUsers ? (member) => { setViewUser(null); setDeleteUserData(member); } : undefined}
      />}

      {viewUser && loggedInUser?.role === "Team Leader" && viewUser.role === "Sales Executive" ? (
        <TeamLeaderMemberView user={viewUser} viewer={loggedInUser} onClose={() => setViewUser(null)} onEdit={canManageUsers ? handleEditMember : undefined} />
      ) : viewUser && (loggedInUser?.role !== "Admin" || showFullMember) && (
        <SalesTeamView
          user={viewUser}
          onClose={() => setViewUser(null)}
          onEdit={canManageUsers ? handleEditMember : undefined}
        />
      )}

      {deleteUserData && canManageUsers && (
        <ConfirmDeleteModal
          item={deleteUserData}
          title={t("teamUi.Delete Team Member?")}
          description={t("teamUi.deleteDescription")}
          itemName={deleteUserData.name}
          itemId={deleteUserData.email}
          confirmText={t("teamUi.Delete Member")}
          cancelText={t("common.cancel")}
          loadingText={t("common.deleting")}
          onConfirm={handleDeleteMember}
          onCancel={() => setDeleteUserData(null)}
          loading={deleting}
        />
      )}
    </div>
  );
}

export default SalesTeam;
