import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck, Sliders, UserCheck } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import {
  approveUserAccount,
  createAdminAccount,
  fetchAdminAuditLog,
  fetchAdminDashboardSummary,
  fetchServerDonations,
  fetchServerJobs,
  fetchServerOrganisations,
  listAdminUsers,
  updateServerSafetyRules,
  verifyServerOrganisation,
  type AdminAuditItem,
  type AdminManagedUser,
  type ServerDonationItem,
  type ServerJobItem,
  type ServerOrgItem,
} from "../lib/api";

export function AdminConsolePage() {
  const [serverUsers, setServerUsers] = useState<AdminManagedUser[]>([]);
  const [serverSummary, setServerSummary] = useState<Record<string, number> | null>(null);
  const [serverAudit, setServerAudit] = useState<AdminAuditItem[]>([]);
  const [serverOrgs, setServerOrgs] = useState<ServerOrgItem[]>([]);
  const [serverDonations, setServerDonations] = useState<ServerDonationItem[]>([]);
  const [serverJobs, setServerJobs] = useState<ServerJobItem[]>([]);
  const [newAdminName, setNewAdminName] = useState("");
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [userActionMsg, setUserActionMsg] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    try {
      const [users, dash, audit, orgs, dons, jobsList] = await Promise.all([
        listAdminUsers(),
        fetchAdminDashboardSummary(),
        fetchAdminAuditLog(),
        fetchServerOrganisations(),
        fetchServerDonations(),
        fetchServerJobs(),
      ]);
      setServerUsers(users);
      setServerSummary(dash);
      setServerAudit(audit);
      setServerOrgs(orgs);
      setServerDonations(dons);
      setServerJobs(jobsList);
    } catch {
      // Optional when backend API offline in isolated vitest
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreateAdmin = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await createAdminAccount({
        full_name: newAdminName,
        email: newAdminEmail,
        password: newAdminPassword,
      });
      setUserActionMsg(`Provisioned Admin account: ${res.email}`);
      setNewAdminName("");
      setNewAdminEmail("");
      setNewAdminPassword("");
      await loadUsers();
    } catch (err) {
      setUserActionMsg(err instanceof Error ? err.message : "Failed to create admin.");
    }
  };
  const {
    organisations,
    batches,
    jobs,
    funds,
    safetyRules,
    matchingWeights,
    auditEvents,
    verifyOrganisation,
    updateSafetyRules,
    updateMatchingWeights,
  } = useAnnaSetu();

  return (
    <>
      <SeoHead
        title="Admin Master Console, Rule Editor & Audit Trail — AnnaSetu"
        description="Full platform visibility across donors, receivers, volunteers, funds, safety rules, and append-only audit logs."
        path="/admin"
        indexable={false}
      />

      <div className="space-y-6">
        {/* Platform-Wide Master Summary (Admin Full Visibility) */}
        <section className="rounded-2xl border border-emerald-900/15 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-stone-950">
              Admin Master Console (Full Platform Access)
            </h1>
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              <Link to="/matching" className="rounded-xl bg-brand-800 px-3 py-2 text-white">
                Open Matching Engine
              </Link>
              <Link to="/safety" className="rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-stone-800">
                Safety Queue
              </Link>
              <Link to="/sponsor" className="rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-stone-800">
                Sponsor Ledger
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
              <span className="text-stone-500">Organisations</span>
              <p className="mt-1 text-xl font-extrabold text-stone-950">
                {serverOrgs.length || organisations.length}
              </p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
              <span className="text-stone-500">Donation Batches</span>
              <p className="mt-1 text-xl font-extrabold text-brand-900">
                {serverSummary?.batches_total ?? batches.length}
              </p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
              <span className="text-stone-500">Confirmed Meals (Server)</span>
              <p className="mt-1 text-xl font-extrabold text-sky-900">
                {serverSummary?.confirmed_meals_delivered ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
              <span className="text-stone-500">Server / Demo Jobs</span>
              <p className="mt-1 text-xl font-extrabold text-indigo-900">
                {serverJobs.length + jobs.length}
              </p>
            </div>
          </div>

          {serverDonations.length > 0 && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-xs space-y-1">
              <strong className="text-stone-900">
                Live Server Batches ({serverDonations.length}) · Pending Orgs:{" "}
                {serverSummary?.pending_org_verifications ?? 0}
              </strong>
              <div className="flex flex-wrap gap-2">
                {serverDonations.slice(0, 6).map((sd) => (
                  <span key={sd.id} className="rounded-lg border border-stone-200 bg-white px-2.5 py-1">
                    <strong>{sd.code}</strong> · {sd.food_name} ({sd.status})
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 text-xs">
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 space-y-2">
              <strong className="text-sm text-stone-900">All Donation Batches ({batches.length})</strong>
              <div className="max-h-44 space-y-1.5 overflow-y-auto">
                {batches.map((b) => (
                  <div key={b.id} className="flex items-center justify-between rounded-lg bg-white p-2 border border-stone-200">
                    <span className="truncate pr-2">
                      <strong>{b.code}</strong> · {b.foodName} ({b.remainingPortions}/{b.totalPortions})
                    </span>
                    <StatusPill status={b.status} />
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 space-y-2">
              <strong className="text-sm text-stone-900">All Transport Jobs &amp; Fund Pools</strong>
              <div className="max-h-44 space-y-1.5 overflow-y-auto">
                {funds.map((f) => (
                  <div key={f.id} className="flex items-center justify-between rounded-lg bg-white p-2 border border-stone-200">
                    <span className="truncate pr-2">{f.sponsorName}</span>
                    <strong className="text-emerald-800">₹{(f.availablePaise / 100).toFixed(2)} avail</strong>
                  </div>
                ))}
                {jobs.map((j) => (
                  <div key={j.id} className="flex items-center justify-between rounded-lg bg-white p-2 border border-stone-200">
                    <span className="truncate pr-2">{j.driverName} ({j.distanceKm} km)</span>
                    <StatusPill status={j.status} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-brand-800" aria-hidden="true" />
              <h2 className="text-lg font-bold text-stone-950">
                User Account Approval &amp; RBAC Queue (Server DB)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void loadUsers()}
              className="rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-800"
            >
              Refresh Users
            </button>
          </div>
          {userActionMsg && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-950">
              {userActionMsg}
            </p>
          )}
          <div className="space-y-2 text-xs">
            {serverUsers.length === 0 ? (
              <p className="text-stone-500">Connect backend server to inspect live user accounts.</p>
            ) : (
              serverUsers.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3"
                >
                  <div>
                    <strong className="text-sm text-stone-900">
                      {u.full_name} ({u.role})
                    </strong>
                    <p className="text-stone-600">
                      {u.email} · Verified: {u.email_verified ? "Yes" : "No"}
                      {u.organisation_name ? ` · Org: ${u.organisation_name}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill status={u.approval_status} />
                    {u.approval_status !== "APPROVED" && (
                      <button
                        type="button"
                        onClick={() => {
                          void (async () => {
                            await approveUserAccount(u.id, "APPROVED", "Approved by Admin console");
                            setUserActionMsg(`Approved ${u.email} (${u.role}).`);
                            await loadUsers();
                          })();
                        }}
                        className="min-h-[36px] rounded-lg bg-brand-800 px-3 font-bold text-white"
                      >
                        Approve User
                      </button>
                    )}
                    {u.role !== "admin" && u.approval_status !== "SUSPENDED" && (
                      <button
                        type="button"
                        onClick={() => {
                          void (async () => {
                            await approveUserAccount(u.id, "SUSPENDED", "Suspended by Admin console");
                            setUserActionMsg(`Suspended ${u.email}.`);
                            await loadUsers();
                          })();
                        }}
                        className="min-h-[36px] rounded-lg border border-red-300 bg-red-50 px-3 font-bold text-red-900"
                      >
                        Suspend
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
          <form onSubmit={(e) => void handleCreateAdmin(e)} className="grid grid-cols-1 gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 sm:grid-cols-4 text-xs">
            <input
              type="text"
              required
              placeholder="New Admin Name"
              value={newAdminName}
              onChange={(e) => setNewAdminName(e.target.value)}
              className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5"
            />
            <input
              type="email"
              required
              placeholder="New Admin Email"
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5"
            />
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="Password (min 8)"
              value={newAdminPassword}
              onChange={(e) => setNewAdminPassword(e.target.value)}
              className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5"
            />
            <button type="submit" className="min-h-[38px] rounded-lg bg-brand-800 px-3 font-bold text-white">
              Add Co-Admin
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-brand-800" aria-hidden="true" />
            <h2 className="text-lg font-bold text-stone-950">
              Organisation Verification &amp; Suspension Queue
            </h2>
          </div>

          <div className="space-y-2.5 text-xs">
            {serverOrgs.map((so) => (
              <div
                key={so.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5"
              >
                <div>
                  <strong className="text-sm text-stone-900">{so.name}</strong>
                  <p className="text-stone-600">Role: {so.role} (Server DB)</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill status={so.verification_status as "PENDING"} />
                  <button
                    type="button"
                    onClick={() => {
                      void (async () => {
                        await verifyServerOrganisation(so.id, "VERIFIED");
                        setUserActionMsg(`Verified server org ${so.name}.`);
                        await loadUsers();
                      })();
                    }}
                    className="min-h-[38px] rounded-lg bg-brand-800 px-3 font-bold text-white"
                  >
                    Verify Org
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void (async () => {
                        await verifyServerOrganisation(so.id, "SUSPENDED");
                        setUserActionMsg(`Suspended server org ${so.name}.`);
                        await loadUsers();
                      })();
                    }}
                    className="min-h-[38px] rounded-lg border border-red-300 bg-red-50 px-3 font-bold text-red-900"
                  >
                    Suspend Org
                  </button>
                </div>
              </div>
            ))}
            {organisations.map((org) => (
              <div
                key={org.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5"
              >
                <div>
                  <strong className="text-sm text-stone-900">{org.name}</strong>
                  <p className="text-stone-600">
                    Role: {org.role} · License: {org.licenseRef ?? "None"} · Violations:{" "}
                    {org.violationsCount}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill status={org.verificationStatus} />
                  <button
                    type="button"
                    onClick={() => verifyOrganisation(org.id, "VERIFIED")}
                    className="min-h-[38px] rounded-lg bg-brand-800 px-3 font-bold text-white"
                  >
                    Verify
                  </button>
                  <button
                    type="button"
                    onClick={() => verifyOrganisation(org.id, "SUSPENDED")}
                    className="min-h-[38px] rounded-lg border border-red-300 bg-red-50 px-3 font-bold text-red-900"
                  >
                    Suspend
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-brand-800" aria-hidden="true" />
              <h2 className="text-base font-bold text-stone-950">
                Configurable Safety Rules ({safetyRules.version})
              </h2>
            </div>
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-950">
              Labelled pilot/demo defaults — review against FSSAI Recovery and Distribution of Surplus Food Regulations, 2019 and a qualified food-safety professional.
            </p>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="font-semibold text-stone-700">
                Cooked Staples Window (min)
                <input
                  type="number"
                  value={safetyRules.categoryWindowsMinutes.COOKED_STAPLES}
                  onChange={(e) =>
                    updateSafetyRules({
                      ...safetyRules,
                      categoryWindowsMinutes: {
                        ...safetyRules.categoryWindowsMinutes,
                        COOKED_STAPLES: Number(e.target.value) || 240,
                      },
                    })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5"
                />
              </label>

              <label className="font-semibold text-stone-700">
                High-Risk Cooked Window (min)
                <input
                  type="number"
                  value={safetyRules.categoryWindowsMinutes.HIGH_RISK_COOKED}
                  onChange={(e) =>
                    updateSafetyRules({
                      ...safetyRules,
                      categoryWindowsMinutes: {
                        ...safetyRules.categoryWindowsMinutes,
                        HIGH_RISK_COOKED: Number(e.target.value) || 120,
                      },
                    })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5"
                />
              </label>

              <label className="font-semibold text-stone-700">
                Min Logistics Buffer (min)
                <input
                  type="number"
                  value={safetyRules.minLogisticsBufferMinutes}
                  onChange={(e) =>
                    updateSafetyRules({
                      ...safetyRules,
                      minLogisticsBufferMinutes: Number(e.target.value) || 25,
                    })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5"
                />
              </label>

              <label className="font-semibold text-stone-700">
                Anomaly Multiplier (x max)
                <input
                  type="number"
                  step="0.5"
                  value={safetyRules.quantityAnomalyMultiplier}
                  onChange={(e) =>
                    updateSafetyRules({
                      ...safetyRules,
                      quantityAnomalyMultiplier: Number(e.target.value) || 2,
                    })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5"
                />
              </label>
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <Sliders className="h-5 w-5 text-brand-800" aria-hidden="true" />
              <h2 className="text-base font-bold text-stone-950">
                Matching Score Weights (Never Bypass Hard Filters)
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
              {(
                [
                  ["deadlineSlack", "Deadline Slack"],
                  ["demandFit", "Demand Fit"],
                  ["distance", "Road ETA"],
                  ["volunteerAvailability", "Volunteer Avail."],
                  ["receiverReliability", "Reliability"],
                  ["fairness", "Fairness"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="font-semibold text-stone-700">
                  {label}
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    value={matchingWeights[key]}
                    onChange={(e) =>
                      updateMatchingWeights({
                        ...matchingWeights,
                        [key]: Number(e.target.value),
                      })
                    }
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5"
                  />
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                void (async () => {
                  try {
                    await updateServerSafetyRules({
                      version: `${safetyRules.version}-edited`,
                      rules_json: safetyRules as unknown as Record<string, unknown>,
                      weights_json: matchingWeights as unknown as Record<string, number>,
                    });
                    setUserActionMsg("Saved safety rules & matching weights to server DB.");
                  } catch (err) {
                    setUserActionMsg(err instanceof Error ? err.message : "Failed to save rules.");
                  }
                })();
              }}
              className="min-h-[40px] rounded-xl bg-brand-800 px-4 text-xs font-bold text-white"
            >
              Save Rules &amp; Weights to Server
            </button>
          </section>
        </div>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-stone-950">Append-Only Audit Trail</h2>
          <div className="mt-3 max-h-[300px] space-y-2 overflow-y-auto text-xs">
            {serverAudit.map((ev) => (
              <div key={ev.id} className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="font-mono text-brand-900">{ev.action}</strong>
                  <span className="text-stone-500">
                    {new Date(ev.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
                  </span>
                </div>
                <p className="mt-1 text-stone-800">{ev.detail}</p>
                <p className="text-[11px] text-stone-500">
                  Role: {ev.actor_role} · Entity: {ev.entity_type}:{ev.entity_id}
                </p>
              </div>
            ))}
            {auditEvents.map((ev) => (
              <div key={ev.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="font-mono text-brand-900">{ev.action}</strong>
                  <span className="text-stone-500">
                    {new Date(ev.timestampIso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
                  </span>
                </div>
                <p className="mt-1 text-stone-800">{ev.detail}</p>
                <p className="text-[11px] text-stone-500">
                  Actor: {ev.actor} ({ev.role}) · Entity: {ev.entityType}:{ev.entityId}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
