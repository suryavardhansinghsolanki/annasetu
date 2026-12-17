import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Button,
  Card,
  Input,
  Stat,
  Table,
  Chart,
  Toast,
  Confirm,
  Modal,
  Skeleton,
  Tabs,
} from "../components/ui";
import { Link } from "react-router-dom";
import {
  ShieldCheck,
  Sliders,
  UserCheck,
  Building2,
  Package,
  Truck,
  Utensils,
  RefreshCw,
} from "lucide-react";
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

  const [section, setSection] = useState("users");
  const [create, setCreate] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const loadUsers = useCallback(async () => {
    try {
      setError("");
      setBusy(true);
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
      setError("Could not refresh server records. Check the connection and retry.");
    } finally {
      setBusy(false);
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
      setCreate(false);
      setNewAdminName("");
      setNewAdminEmail("");
      setNewAdminPassword("");
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create admin.");
    }
  };
  const {
    locale,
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

  const hi = locale === "hi";
  const action = async (run: () => Promise<unknown>, message: string) => {
    setError("");
    setUserActionMsg(null);
    try {
      await run();
      setUserActionMsg(message);
      await loadUsers();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save changes. Try again.");
    }
  };
  const registry = [
    ...serverOrgs.map((o) => ({
      id: o.id,
      name: o.name,
      role: o.role,
      status: o.verification_status,
      server: true,
    })),
    ...organisations.map((o) => ({
      id: o.id,
      name: o.name,
      role: o.role,
      status: o.verificationStatus,
      server: false,
    })),
  ];
  const audit = [
    ...serverAudit.map((e) => ({
      id: e.id,
      action: e.action,
      detail: e.detail,
      actor: e.actor_role,
      entity: e.entity_type + " · " + e.entity_id,
      time: e.created_at,
    })),
    ...auditEvents.map((e) => ({
      id: e.id,
      action: e.action,
      detail: e.detail,
      actor: e.actor + " · " + e.role,
      entity: e.entityType + " · " + e.entityId,
      time: e.timestampIso,
    })),
  ];
  const inventory = [
    ...serverDonations.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.food_name,
      status: b.status,
      portions: b.remaining_portions + "/" + b.total_portions,
      source: "Server",
    })),
    ...batches.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.foodName,
      status: b.status,
      portions: b.remainingPortions + "/" + b.totalPortions,
      source: "Local",
    })),
  ];
  const verify = (o: (typeof registry)[number], status: "SUSPENDED" | "VERIFIED") => {
    const message = (status === "VERIFIED" ? "Verified " : "Suspended ") + o.name;
    if (o.server) void action(() => verifyServerOrganisation(o.id, status), message);
    else {
      verifyOrganisation(o.id, status);
      setUserActionMsg(message);
    }
  };
  return (
    <>
      <SeoHead
        title="Admin Master Console, Rule Editor & Audit Trail — AnnaSetu"
        description="Full platform visibility across donors, receivers, volunteers, funds, safety rules, and append-only audit logs."
        path="/admin"
        indexable={false}
      />

      <div className="stack">
        <div className="row page-head">
          <div>
            <h1>
              {hi ? (
                "एडमिन कंसोल"
              ) : (
                <>
                  Admin Master Console <small>(Full Platform Access)</small>
                </>
              )}
            </h1>
            <p>
              {hi
                ? "खाते, भोजन और परिवहन की समीक्षा करें।"
                : "Manage accounts, meal deliveries and transport across the network."}
            </p>
          </div>
          <div className="actions">
            <Link className="btn secondary" to="/safety">
              Safety queue
            </Link>
            <Link className="btn primary" to="/matching">
              Match meals
            </Link>
          </div>
        </div>
        {error && (
          <Toast tone="danger">
            {error}{" "}
            <button className="underline" onClick={() => void loadUsers()}>
              Retry
            </button>
          </Toast>
        )}
        {userActionMsg && <Toast onClose={() => setUserActionMsg(null)}>{userActionMsg}</Toast>}
        {busy && !serverSummary ? (
          <Skeleton />
        ) : (
          <div className="stats">
            <Stat
              icon={Building2}
              value={serverOrgs.length || organisations.length}
              label={hi ? "संस्थाएँ" : "Organisations"}
              hint={(serverSummary?.pending_org_verifications ?? 0) + " pending verification"}
            />
            <Stat
              icon={Package}
              tone="warning"
              value={serverSummary?.batches_total ?? batches.length}
              label={hi ? "दान बैच" : "Donation batches"}
              hint={serverSummary ? "Server records" : "Local pilot"}
            />
            <Stat
              icon={Utensils}
              value={serverSummary?.confirmed_meals_delivered ?? 0}
              label={hi ? "पुष्ट भोजन" : "Meals delivered"}
              hint="Confirmed receipts"
            />
            <Stat
              icon={Truck}
              tone="info"
              value={serverJobs.length + jobs.length}
              label={hi ? "परिवहन" : "Transport jobs"}
              hint={serverJobs.length + " server · " + jobs.length + " local"}
            />
          </div>
        )}
        <Tabs
          label="Console sections"
          options={[
            ["users", hi ? "खाते" : "Accounts"],
            ["orgs", hi ? "संस्थाएँ" : "Organisations"],
            ["operations", hi ? "संचालन" : "Operations"],
            ["rules", hi ? "नियम" : "Rules"],
            ["audit", hi ? "इतिहास" : "Audit trail"],
          ]}
          value={section}
          onChange={setSection}
        />
        {section === "users" && (
          <>
            <Card className="stack">
              <div className="row">
                <h2 className="actions">
                  <UserCheck size={21} />
                  User Account Approval &amp; RBAC Queue (Server DB)
                </h2>
                <div className="actions">
                  <Button
                    variant="secondary"
                    aria-label="Refresh Users"
                    onClick={() => void loadUsers()}
                    busy={busy}
                  >
                    <RefreshCw />
                  </Button>
                  <Button onClick={() => setCreate(true)}>Add co-admin</Button>
                </div>
              </div>
              <Table
                rows={[...serverUsers].sort(
                  (a, b) =>
                    Number(b.approval_status === "PENDING") - Number(a.approval_status === "PENDING"),
                )}
                title="accounts"
                empty="New signups will appear here for review."
                filter={(u) => u.approval_status}
                columns={[
                  {
                    label: "Name",
                    value: (u) => u.full_name + " " + u.email,
                    render: (u) => (
                      <>
                        <strong>{u.full_name}</strong>
                        <p>{u.email}</p>
                        <small>{u.email_verified ? "Verified email" : "Unverified email"}</small>
                      </>
                    ),
                  },
                  {
                    label: "Role",
                    value: (u) => u.role,
                    render: (u) => (
                      <>
                        {u.role.replace("_", " ")}
                        <p>{u.organisation_name}</p>
                      </>
                    ),
                  },
                  {
                    label: "Status",
                    value: (u) => u.approval_status,
                    render: (u) => <StatusPill status={u.approval_status} />,
                  },
                  {
                    label: "Actions",
                    value: () => "",
                    render: (u) => (
                      <div className="actions">
                        {u.approval_status !== "APPROVED" && (
                          <Button
                            onClick={() =>
                              void action(
                                () => approveUserAccount(u.id, "APPROVED", "Approved by Admin console"),
                                "Approved " + u.email + " (" + u.role + ").",
                              )
                            }
                          >
                            Approve User
                          </Button>
                        )}
                        {u.role !== "admin" && u.approval_status !== "SUSPENDED" ? (
                          <Confirm
                            title="Suspend access?"
                            detail={"This will suspend " + u.email + "."}
                            onConfirm={() =>
                              void action(
                                () =>
                                  approveUserAccount(u.id, "SUSPENDED", "Suspended by Admin console"),
                                "Suspended " + u.email + ".",
                              )
                            }
                          >
                            Suspend
                          </Confirm>
                        ) : u.role === "admin" ? (
                          "Protected"
                        ) : null}
                      </div>
                    ),
                  },
                ]}
              />
            </Card>
            <Card>
              <Chart
                title="Accounts by role"
                entries={[...new Set(serverUsers.map((u) => u.role))].map((r) => [
                  r.replace("_", " "),
                  serverUsers.filter((u) => u.role === r).length,
                ])}
              />
            </Card>
            {create && (
              <Modal title="Add co-admin" onClose={() => setCreate(false)}>
                <p>This account will have full administrator access.</p>
                {error && <Toast tone="danger">{error}</Toast>}
                <form className="stack" onSubmit={handleCreateAdmin}>
                  <Input
                    required
                    label="Full name"
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                  />
                  <Input
                    type="email"
                    label="Email"
                    value={newAdminEmail}
                    required
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                  />
                  <Input
                    type="password"
                    autoComplete="new-password"
                    label="Password (min 8 characters)"
                    required
                    minLength={8}
                    value={newAdminPassword}
                    onChange={(e) => setNewAdminPassword(e.target.value)}
                  />
                  <Button type="submit">Confirm admin access</Button>
                </form>
              </Modal>
            )}
          </>
        )}
        {section === "orgs" && (
          <Card className="stack">
            <h2>Organisation verification</h2>
            <Table
              title="organisations"
              rows={registry}
              empty="Registered organisations will appear here."
              filter={(o) => o.status}
              columns={[
                { label: "Organisation", value: (o) => o.name },
                { label: "Role", value: (o) => o.role },
                { label: "Source", value: (o) => (o.server ? "Server" : "Local") },
                {
                  label: "Status",
                  value: (o) => o.status,
                  render: (o) => <StatusPill status={o.status} />,
                },
                {
                  label: "Actions",
                  value: () => "",
                  render: (o) => (
                    <div className="actions">
                      <Button onClick={() => verify(o, "VERIFIED")}>Verify</Button>
                      <Confirm
                        title="Suspend organisation?"
                        detail={o.name}
                        onConfirm={() => verify(o, "SUSPENDED")}
                      >
                        Suspend
                      </Confirm>
                    </div>
                  ),
                },
              ]}
            />
          </Card>
        )}
        {section === "operations" && (
          <>
            <Card className="stack">
              <h2>Donation batches</h2>
              <Table
                rows={inventory}
                title="batches"
                empty="New donations will appear here."
                filter={(b) => b.status}
                columns={[
                  { label: "Code", value: (b) => b.code },
                  { label: "Food", value: (b) => b.name },
                  { label: "Remaining", value: (b) => b.portions },
                  { label: "Source", value: (b) => b.source },
                  {
                    label: "Status",
                    value: (b) => b.status,
                    render: (b) => <StatusPill status={b.status} />,
                  },
                ]}
              />
            </Card>
            <Card className="stack">
              <div className="row">
                <h2>Transport & funding</h2>
                <Link to="/sponsor" className="text-link">
                  Open sponsor ledger
                </Link>
              </div>
              {funds.map((f) => (
                <div key={f.id} className="row">
                  <span>{f.sponsorName}</span>
                  <strong>₹{(f.availablePaise / 100).toFixed(2)} available</strong>
                </div>
              ))}
              {jobs.map((j) => (
                <div className="row" key={j.id}>
                  {j.driverName} · {j.distanceKm} km <StatusPill status={j.status} />
                </div>
              ))}
              {serverJobs.map((j) => (
                <div className="row" key={j.id}>
                  {j.batch_code} · {j.distance_km} km <StatusPill status={j.status} />
                </div>
              ))}
            </Card>
          </>
        )}
        {section === "rules" && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card className="stack">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 color-success" aria-hidden="true" />
                <h2>Safety rules ({safetyRules.version})</h2>
              </div>
              <p className="rounded-xl border border-soft tint-warning p-3 text-xs color-warning">
                Labelled pilot/demo defaults — review against FSSAI Recovery and Distribution of Surplus
                Food Regulations, 2019 and a qualified food-safety professional.
              </p>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="font-semibold">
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
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-soft px-2.5"
                  />
                </label>

                <label className="font-semibold">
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
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-soft px-2.5"
                  />
                </label>

                <label className="font-semibold">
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
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-soft px-2.5"
                  />
                </label>

                <label className="font-semibold">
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
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-soft px-2.5"
                  />
                </label>
              </div>
            </Card>

            <Card className="stack">
              <div className="flex items-center gap-2">
                <Sliders className="h-5 w-5 color-success" aria-hidden="true" />
                <h2>Match weights</h2>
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
                  <label key={key} className="font-semibold">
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
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-soft px-2.5"
                    />
                  </label>
                ))}
              </div>

              <Confirm
                variant="primary"
                title="Save rules to the server?"
                detail="These settings affect safety screening and matching across the network. Hard filters always apply."
                onConfirm={() =>
                  void action(
                    () =>
                      updateServerSafetyRules({
                        version: safetyRules.version + "-edited",
                        rules_json: safetyRules as unknown as Record<string, unknown>,
                        weights_json: matchingWeights as unknown as Record<string, number>,
                      }),
                    "Saved safety rules and match weights.",
                  )
                }
              >
                Save rules & weights
              </Confirm>
            </Card>
          </div>
        )}
        {section === "audit" && (
          <Card className="stack">
            <h2>Audit trail</h2>
            <Table
              title="events"
              rows={audit}
              empty="Changes to accounts and donations will appear here."
              columns={[
                {
                  label: "Time (IST)",
                  value: (e) => e.time,
                  render: (e) => new Date(e.time).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
                },
                { label: "Action", value: (e) => e.action },
                { label: "Actor", value: (e) => e.actor },
                { label: "Entity", value: (e) => e.entity },
                { label: "Detail", value: (e) => e.detail },
              ]}
            />
          </Card>
        )}
      </div>
    </>
  );
}
