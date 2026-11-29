import { useCallback, useEffect, useMemo, useState } from "react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import DataTable from "../../components/DataTable";
import AlertBox from "../../components/AlertBox";
import Modal from "../../components/Modal";
import {
  CheckCircleIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  ShieldIcon,
  UsersIcon,
} from "../../components/Icons";
import {
  createAdminAccount,
  getAdminAccounts,
  resetAdminAccountPassword,
  updateAdminAccount,
  updateAdminAccountStatus,
} from "../../services/adminApi";

export default function AdminAccountsView({ currentUser, onCurrentAdminUpdated }) {
  const [accounts, setAccounts] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const [success, setSuccess] = useState("");

  const [accountModal, setAccountModal] = useState(null);
  const [passwordModal, setPasswordModal] = useState(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getAdminAccounts();
      setAccounts(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load Admin accounts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    getAdminAccounts()
      .then((data) => {
        if (!cancelled) {
          setAccounts(Array.isArray(data) ? data : []);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Unable to load Admin accounts.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      const matchesStatus =
        statusFilter === "All" ||
        (statusFilter === "Active" ? acc.isActive : !acc.isActive);
      const matchesQuery =
        !q ||
        `${acc.adminId} ${acc.name} ${acc.email} ${acc.department}`
          .toLowerCase()
          .includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [accounts, search, statusFilter]);

  const currentUserId = currentUser?.id || currentUser?._id;
  const activeCount = accounts.filter((a) => a.isActive).length;

  const openCreate = () => {
    setError("");
    setModalError("");
    setSuccess("");
    setAccountModal({
      mode: "create",
      adminId: "",
      name: "",
      email: "",
      department: "Administration",
      phone: "",
      password: "",
    });
  };

  const openEdit = (acc) => {
    setError("");
    setModalError("");
    setSuccess("");
    setAccountModal({
      mode: "edit",
      _id: acc._id,
      adminId: acc.adminId,
      name: acc.name || "",
      email: acc.email || "",
      department: acc.department || "Administration",
      phone: acc.phone || "",
    });
  };

  const handleSaveAccount = async (event) => {
    event.preventDefault();
    if (!accountModal) return;
    setSaving(true);
    setModalError("");
    setSuccess("");
    try {
      if (accountModal.mode === "create") {
        const res = await createAdminAccount({
          adminId: accountModal.adminId.trim() || undefined,
          name: accountModal.name.trim(),
          email: accountModal.email.trim(),
          department: accountModal.department.trim(),
          phone: accountModal.phone.trim(),
          password: accountModal.password,
        });
        setSuccess(res.message || "Admin account created.");
      } else {
        const res = await updateAdminAccount(accountModal._id, {
          name: accountModal.name.trim(),
          email: accountModal.email.trim(),
          department: accountModal.department.trim(),
          phone: accountModal.phone.trim(),
        });
        setSuccess(res.message || "Admin account updated.");
        if (currentUserId && String(accountModal._id) === String(currentUserId)) {
          onCurrentAdminUpdated?.(res.account);
        }
      }
      setAccountModal(null);
      await loadAccounts();
    } catch (err) {
      setModalError(err.message || "Unable to save Admin account.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (acc) => {
    setError("");
    setSuccess("");
    try {
      const res = await updateAdminAccountStatus(acc._id, !acc.isActive);
      setSuccess(res.message || "Admin status updated.");
      await loadAccounts();
    } catch (err) {
      setError(err.message || "Unable to update Admin status.");
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    if (!passwordModal) return;
    if (passwordModal.password !== passwordModal.confirmPassword) {
      setModalError("New password and confirmation do not match.");
      return;
    }
    setSaving(true);
    setModalError("");
    setSuccess("");
    try {
      const res = await resetAdminAccountPassword(
        passwordModal._id,
        passwordModal.password
      );
      setPasswordModal(null);
      setSuccess(res.message || "Admin password reset successfully.");
    } catch (err) {
      setModalError(err.message || "Unable to reset Admin password.");
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: "adminId", label: "Admin ID" },
    {
      key: "name",
      label: "Administrator",
      render: (acc) => (
        <div>
          <strong>{acc.name}</strong>
          {currentUserId && String(acc._id) === String(currentUserId) && (
            <span className="cs-badge cs-badge--info" style={{ marginLeft: 8 }}>
              You
            </span>
          )}
        </div>
      ),
    },
    { key: "email", label: "Email" },
    { key: "department", label: "Department" },
    {
      key: "isActive",
      label: "Status",
      render: (acc) => (
        <span
          className={`cs-badge ${
            acc.isActive ? "cs-badge--success" : "cs-badge--danger"
          }`}
        >
          {acc.isActive ? "Active" : "Inactive"}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      render: (acc) => {
        const isSelf = currentUserId && String(acc._id) === String(currentUserId);
        return (
          <div className="cs-form-actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary cs-btn--sm"
              onClick={() => openEdit(acc)}
            >
              Edit
            </button>
            <button
              type="button"
              className="cs-btn cs-btn--secondary cs-btn--sm"
              onClick={() => {
                setError("");
                setModalError("");
                setSuccess("");
                setPasswordModal({
                  _id: acc._id,
                  adminId: acc.adminId,
                  name: acc.name,
                  password: "",
                  confirmPassword: "",
                });
              }}
            >
              Reset Password
            </button>
            <button
              type="button"
              className="cs-btn cs-btn--ghost cs-btn--sm"
              disabled={isSelf && acc.isActive}
              title={
                isSelf && acc.isActive
                  ? "Cannot deactivate your own active Admin account"
                  : undefined
              }
              onClick={() => handleToggleStatus(acc)}
            >
              {acc.isActive ? "Deactivate" : "Activate"}
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="cs-stack">
      <PageHeader
        eyebrow="ADMINISTRATION · SECURITY"
        title="Admin Account Management"
        subtitle="Manage authorized CareSync hospital administrators, access states, and password resets."
        actions={
          <div className="cs-form-actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={loadAccounts}
              disabled={loading}
            >
              <RefreshIcon size={16} />
              <span>{loading ? "Refreshing..." : "Refresh"}</span>
            </button>
            <button
              type="button"
              className="cs-btn cs-btn--primary"
              onClick={openCreate}
            >
              <PlusIcon size={16} />
              <span>Add Admin Account</span>
            </button>
          </div>
        }
      />

      {error && (
        <AlertBox tone="danger" message={error} onDismiss={() => setError("")} />
      )}
      {success && (
        <AlertBox tone="success" message={success} onDismiss={() => setSuccess("")} />
      )}

      <section className="cs-stats-grid cs-stats-grid--3">
        <StatCard
          title="Total Admin Accounts"
          value={accounts.length}
          caption="Database-registered administrators"
          icon={<UsersIcon size={18} />}
          tone="blue"
        />
        <StatCard
          title="Active Administrators"
          value={activeCount}
          caption={`${accounts.length - activeCount} deactivated`}
          icon={<CheckCircleIcon size={18} />}
          tone="green"
        />
        <StatCard
          title="Signed-In Admin"
          value={currentUser?.adminId || "Session"}
          caption={currentUser?.email || "Authenticated"}
          icon={<ShieldIcon size={18} />}
          tone="teal"
        />
      </section>

      <section className="cs-panel">
        <div className="cs-toolbar">
          <div className="cs-search-wrap">
            <SearchIcon size={16} />
            <input
              type="search"
              className="cs-input"
              placeholder="Search Admin ID, name, email, or department..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="cs-filter-pills">
            {["All", "Active", "Inactive"].map((status) => (
              <button
                key={status}
                type="button"
                className={`cs-filter-pill ${
                  statusFilter === status ? "is-active" : ""
                }`}
                onClick={() => setStatusFilter(status)}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={filteredAccounts}
          loading={loading}
          loadingText="Loading administrator accounts..."
          emptyTitle="No matching Admin accounts"
          emptyMessage="Adjust your search or create a new Admin account."
        />
      </section>

      <Modal
        open={Boolean(accountModal)}
        onClose={() => {
          setModalError("");
          setAccountModal(null);
        }}
        title={
          accountModal?.mode === "edit"
            ? `Edit Admin · ${accountModal.adminId}`
            : "Create Admin Account"
        }
        subtitle="Admin accounts are provisioned strictly by existing CareSync Administrators."
      >
        {accountModal && (
          <form className="cs-form" onSubmit={handleSaveAccount}>
            {modalError && (
              <AlertBox
                tone="danger"
                message={modalError}
                onDismiss={() => setModalError("")}
              />
            )}
            <div className="cs-form-grid">
              {accountModal.mode === "create" && (
                <div className="cs-field">
                  <label>Admin ID (optional, auto-generated if blank)</label>
                  <input
                    className="cs-input"
                    value={accountModal.adminId}
                    onChange={(e) =>
                      setAccountModal((p) => ({ ...p, adminId: e.target.value }))
                    }
                    placeholder="e.g. ADM-003"
                  />
                </div>
              )}
              <div className="cs-field">
                <label>Full Name *</label>
                <input
                  className="cs-input"
                  value={accountModal.name}
                  onChange={(e) =>
                    setAccountModal((p) => ({ ...p, name: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="cs-field">
                <label>Email Address *</label>
                <input
                  type="email"
                  className="cs-input"
                  value={accountModal.email}
                  onChange={(e) =>
                    setAccountModal((p) => ({ ...p, email: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="cs-field">
                <label>Department</label>
                <input
                  className="cs-input"
                  value={accountModal.department}
                  onChange={(e) =>
                    setAccountModal((p) => ({ ...p, department: e.target.value }))
                  }
                />
              </div>
              <div className="cs-field">
                <label>Phone</label>
                <input
                  className="cs-input"
                  value={accountModal.phone}
                  onChange={(e) =>
                    setAccountModal((p) => ({ ...p, phone: e.target.value }))
                  }
                />
              </div>
              {accountModal.mode === "create" && (
                <div className="cs-field cs-field--full">
                  <label>Initial Password (minimum 8 characters) *</label>
                  <input
                    type="password"
                    minLength={8}
                    className="cs-input"
                    value={accountModal.password}
                    onChange={(e) =>
                      setAccountModal((p) => ({ ...p, password: e.target.value }))
                    }
                    required
                  />
                </div>
              )}
            </div>
            <div className="cs-form-actions">
              <button
                type="button"
                className="cs-btn cs-btn--secondary"
                onClick={() => setAccountModal(null)}
              >
                Cancel
              </button>
              <button type="submit" className="cs-btn cs-btn--primary" disabled={saving}>
                {saving ? "Saving..." : "Save Admin Account"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(passwordModal)}
        onClose={() => {
          setModalError("");
          setPasswordModal(null);
        }}
        title={`Reset Admin Password · ${passwordModal?.adminId || ""}`}
        subtitle={`Administrator: ${passwordModal?.name || ""}`}
      >
        {passwordModal && (
          <form className="cs-form" onSubmit={handleResetPassword}>
            {modalError && (
              <AlertBox
                tone="danger"
                message={modalError}
                onDismiss={() => setModalError("")}
              />
            )}
            <div className="cs-field">
              <label>New Password (minimum 8 characters) *</label>
              <input
                type="password"
                minLength={8}
                className="cs-input"
                value={passwordModal.password}
                onChange={(e) =>
                  setPasswordModal((p) => ({ ...p, password: e.target.value }))
                }
                required
              />
            </div>
            <div className="cs-field">
              <label>Confirm New Password *</label>
              <input
                type="password"
                minLength={8}
                className="cs-input"
                value={passwordModal.confirmPassword}
                onChange={(e) =>
                  setPasswordModal((p) => ({
                    ...p,
                    confirmPassword: e.target.value,
                  }))
                }
                required
              />
            </div>
            <div className="cs-form-actions">
              <button
                type="button"
                className="cs-btn cs-btn--secondary"
                onClick={() => setPasswordModal(null)}
              >
                Cancel
              </button>
              <button type="submit" className="cs-btn cs-btn--primary" disabled={saving}>
                {saving ? "Updating..." : "Update Password"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
