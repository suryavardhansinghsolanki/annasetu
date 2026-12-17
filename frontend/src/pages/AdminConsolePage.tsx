import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck, Sliders, UserCheck } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import { approveUserAccount, listAdminUsers, type AdminManagedUser } from "../lib/api";

export function AdminConsolePage() {
  const [serverUsers, setServerUsers] = useState<AdminManagedUser[]>([]);
  const [userActionMsg, setUserActionMsg] = useState<string | null>(null);
  const loadUsers = useCallback(async () => {
    try {
      setServerUsers(await listAdminUsers());
    } catch {
      // Optional when backend API offline in isolated vitest
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);
  const {
    organisations,
    batches,
    demands,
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
              <p className="mt-1 text-xl font-extrabold text-stone-950">{organisations.length}</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
              <span className="text-stone-500">Donation Batches</span>
              <p className="mt-1 text-xl font-extrabold text-brand-900">{batches.length}</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
              <span className="text-stone-500">Receiver Demands</span>
              <p className="mt-1 text-xl font-extrabold text-sky-900">{demands.length}</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
              <span className="text-stone-500">Active / Total Jobs</span>
              <p className="mt-1 text-xl font-extrabold text-indigo-900">{jobs.length}</p>
            </div>
          </div>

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
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-brand-800" aria-hidden="true" />
            <h2 className="text-lg font-bold text-stone-950">
              Organisation Verification &amp; Suspension Queue
            </h2>
          </div>

          <div className="space-y-2.5 text-xs">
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
          </section>
        </div>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-stone-950">Append-Only Audit Trail</h2>
          <div className="mt-3 max-h-[300px] space-y-2 overflow-y-auto text-xs">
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
