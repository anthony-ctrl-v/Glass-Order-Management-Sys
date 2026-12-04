import { useEffect, useState, type FormEvent } from "react";
import { api } from "./api";
import type { Department, StaffAccount, StaffRole, StaffUser } from "./types";

type Props = {
  currentUser: StaffUser;
};

const roleLabels: Record<StaffRole, string> = {
  ADMINISTRATOR: "Administrator",
  SUPERVISOR: "Supervisor",
  PRODUCTION_STAFF: "Production Staff",
};

export function StaffManager({ currentUser }: Props) {
  const [accounts, setAccounts] = useState<StaffAccount[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<StaffRole>("PRODUCTION_STAFF");
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [departmentEditorId, setDepartmentEditorId] = useState<string | null>(null);
  const [selectedDepartmentIds, setSelectedDepartmentIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refreshAccounts() {
    setError("");
    try {
      const [staffRows, departmentRows] = await Promise.all([api.staff(), api.productionDepartments()]);
      setAccounts(staffRows);
      setDepartments(departmentRows);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load staff accounts.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshAccounts();
  }, []);

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.createStaff({ username, displayName, password, role });
      setUsername("");
      setDisplayName("");
      setPassword("");
      setRole("PRODUCTION_STAFF");
      setCreatingAccount(false);
      await refreshAccounts();
      setNotice("Staff account created. Share the username and password directly with the employee.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the staff account.");
    } finally {
      setSaving(false);
    }
  }

  function cancelCreateAccount() {
    setCreatingAccount(false);
    setUsername("");
    setDisplayName("");
    setPassword("");
    setRole("PRODUCTION_STAFF");
  }

  async function toggleActive(account: StaffAccount) {
    if (account.active && !window.confirm(`Disable ${account.displayName}'s account? They will be signed out.`)) return;
    setError("");
    setNotice("");
    try {
      await api.updateStaffStatus(account.id, !account.active);
      await refreshAccounts();
      setNotice(`${account.displayName}'s account was ${account.active ? "disabled" : "reactivated"}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update the staff account.");
    }
  }

  async function submitPasswordReset(event: FormEvent<HTMLFormElement>, account: StaffAccount) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.resetStaffPassword(account.id, resetPassword);
      setResettingId(null);
      setResetPassword("");
      setNotice(`${account.displayName}'s password was reset. Their existing sessions were ended.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not reset the password.");
    } finally {
      setSaving(false);
    }
  }

  function editDepartments(account: StaffAccount) {
    setDepartmentEditorId(account.id);
    setSelectedDepartmentIds(account.departments.map((department) => department.id));
    setResettingId(null);
    setError("");
    setNotice("");
  }

  async function submitDepartmentAssignments(event: FormEvent<HTMLFormElement>, account: StaffAccount) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.updateStaffDepartments(account.id, selectedDepartmentIds);
      setDepartmentEditorId(null);
      setSelectedDepartmentIds([]);
      await refreshAccounts();
      setNotice(`${account.displayName}'s departments were updated.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update department assignments.");
    } finally {
      setSaving(false);
    }
  }

  const availableRoles: StaffRole[] = currentUser.role === "ADMINISTRATOR"
    ? ["ADMINISTRATOR", "SUPERVISOR", "PRODUCTION_STAFF"]
    : ["SUPERVISOR", "PRODUCTION_STAFF"];

  return (
    <div className="staff-layout">
      <section className="panel staff-list-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">STAFF DIRECTORY</p><h2>Staff accounts</h2></div>
          <div className="staff-directory-actions">
            <span className="count-pill">{accounts.length}</span>
            <button
              className="edit-button"
              type="button"
              aria-expanded={creatingAccount}
              aria-controls="staff-create-form"
              onClick={() => {
                if (creatingAccount) cancelCreateAccount();
                else {
                  setError("");
                  setNotice("");
                  setCreatingAccount(true);
                }
              }}
            >{creatingAccount ? "Cancel" : "Add staff account"}</button>
          </div>
        </div>
        {error && <div className="alert error" role="alert">{error}</div>}
        {notice && <div className="alert success" role="status">{notice}</div>}
        {creatingAccount && <form id="staff-create-form" className="staff-create-form form-stack" onSubmit={(event) => void createAccount(event)}>
          <label>Employee name<input required maxLength={120} value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label>
          <label>Username<input required minLength={3} maxLength={64} autoComplete="off" value={username} onChange={(event) => setUsername(event.target.value)} /><span className="form-hint">3–64 letters, numbers, periods, underscores, or hyphens. Usernames are case-insensitive.</span></label>
          <label>Role<select value={role} onChange={(event) => setRole(event.target.value as StaffRole)}>{availableRoles.map((value) => <option value={value} key={value}>{roleLabels[value]}</option>)}</select></label>
          <label>Initial password<input required maxLength={128} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} /><span className="form-hint">Any non-empty password up to 128 characters. Passwords cannot be viewed after saving; an account manager can reset one.</span></label>
          <div className="staff-create-actions">
            <button className="edit-button" type="button" onClick={cancelCreateAccount}>Cancel</button>
            <button className="primary-button" type="submit" disabled={saving}>{saving ? "Creating account…" : "Create account"}</button>
          </div>
        </form>}
        {loading ? <div className="loading">Loading staff accounts…</div> : accounts.length === 0 ? (
          <p className="muted">No staff accounts were found.</p>
        ) : (
          <ul className="staff-list">{accounts.map((account) => {
            const canManageAccount = currentUser.role === "ADMINISTRATOR" || account.role !== "ADMINISTRATOR";
            return <li key={account.id} className={!account.active ? "inactive" : ""}>
              <div className="staff-account-heading">
                <span className="customer-avatar">{account.displayName.slice(0, 1).toUpperCase()}</span>
                <span className="customer-info"><strong>{account.displayName}</strong><small>@{account.username} · {roleLabels[account.role]}</small></span>
                <span className={`catalog-status ${account.active ? "active" : ""}`}>{account.active ? "Active" : "Disabled"}</span>
              </div>
              <div className="staff-department-summary">
                <span className="muted">{account.departments.length ? account.departments.map((department) => department.name).join(" · ") : "No departments assigned"}</span>
                {(currentUser.role === "ADMINISTRATOR" || account.role !== "ADMINISTRATOR") && <button className="edit-button" type="button" aria-expanded={departmentEditorId === account.id} onClick={() => departmentEditorId === account.id ? setDepartmentEditorId(null) : editDepartments(account)}>
                  {departmentEditorId === account.id ? "Cancel" : "Assign departments"}
                </button>}
              </div>
              <div className="staff-account-actions">
                {!canManageAccount ? <span className="muted">Administrator account</span> : <>
                  <button className="edit-button" type="button" disabled={account.id === currentUser.id} onClick={() => void toggleActive(account)}>{account.active ? "Disable account" : "Reactivate"}</button>
                  {account.id !== currentUser.id && <button className="edit-button" type="button" aria-expanded={resettingId === account.id} onClick={() => { setResettingId(resettingId === account.id ? null : account.id); setResetPassword(""); }}>{resettingId === account.id ? "Cancel reset" : "Reset password"}</button>}
                </>}
              </div>
              {resettingId === account.id && canManageAccount && <form className="staff-reset-form form-stack" onSubmit={(event) => void submitPasswordReset(event, account)}>
                <label>New password<input required maxLength={128} type="password" autoComplete="new-password" value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} /></label>
                <button className="secondary-button" type="submit" disabled={saving}>{saving ? "Saving…" : "Set new password"}</button>
              </form>}
              {departmentEditorId === account.id && canManageAccount && <form className="staff-department-form" onSubmit={(event) => void submitDepartmentAssignments(event, account)}>
                <fieldset className="department-options">
                  <legend>Assign departments</legend>
                  {departments.map((department) => <label className="checkbox-label" key={department.id}>
                    <input
                      type="checkbox"
                      checked={selectedDepartmentIds.includes(department.id)}
                      onChange={(event) => setSelectedDepartmentIds((selected) => event.target.checked
                        ? [...selected, department.id]
                        : selected.filter((id) => id !== department.id))}
                    />
                    {department.name}
                  </label>)}
                </fieldset>
                <button className="edit-button" type="submit" disabled={saving}>{saving ? "Saving…" : "Save departments"}</button>
              </form>}
            </li>;
          })}</ul>
        )}
      </section>
    </div>
  );
}
