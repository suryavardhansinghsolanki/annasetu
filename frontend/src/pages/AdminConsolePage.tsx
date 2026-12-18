import { useTranslation } from "../i18n/locale";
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
  const translate = useTranslation();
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
      setError(translate("Could not refresh server records. Check the connection and retry.", "सर्वर से रिकॉर्ड नहीं मिले। कनेक्शन जाँचकर फिर कोशिश करें।"));
    } finally {
      setBusy(false);
    }
  }, [translate]);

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
        title={translate("Admin Master Console, Rule Editor & Audit Trail — AnnaSetu", "प्रशासन और गतिविधि रिकॉर्ड — AnnaSetu")}
        description={translate("Full platform visibility across donors, receivers, volunteers, funds, safety rules, and append-only audit logs.", "दान, संस्थाएँ, स्वयंसेवक, निधि और सुरक्षा नियम देखें।")}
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
                  {translate("Admin Master Console", "प्रशासन केंद्र")} <small>{translate("(Full Platform Access)", "(पूर्ण पहुँच)")}</small>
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
              {translate("Safety queue", "सुरक्षा समीक्षा")}
            </Link>
            <Link className="btn primary" to="/matching">
              {translate("Match meals", "भोजन आवंटन")}
            </Link>
          </div>
        </div>
        {error && (
          <Toast tone="danger">
            {error}{" "}
            <button className="underline" onClick={() => void loadUsers()}>
              {translate("Retry", "फिर कोशिश करें")}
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
              label={hi ? "दान बैच" : translate("Donation batches", "दान के बैच")}
              hint={serverSummary ? translate("Server records", "सर्वर रिकॉर्ड") : translate("Local pilot", "स्थानीय पायलट")}
            />
            <Stat
              icon={Utensils}
              value={serverSummary?.confirmed_meals_delivered ?? 0}
              label={hi ? "पुष्ट भोजन" : "Meals delivered"}
              hint={translate("Confirmed receipts", "पुष्ट प्राप्तियाँ")}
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
          label={translate("Console sections", "प्रशासन के अनुभाग")}
          options={[
            ["users", hi ? "खाते" : "Accounts"],
            ["orgs", hi ? "संस्थाएँ" : "Organisations"],
            ["operations", hi ? "संचालन" : "Operations"],
            ["rules", hi ? "नियम" : "Rules"],
            ["audit", hi ? "इतिहास" : translate("Audit trail", "गतिविधि रिकॉर्ड")],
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
                  {translate("User Account Approval & RBAC Queue (Server DB)", "खाते और भूमिका की मंज़ूरी (सर्वर)")}
                </h2>
                <div className="actions">
                  <Button
                    variant="secondary"
                    aria-label={translate("Refresh Users", "सूची अपडेट करें")}
                    onClick={() => void loadUsers()}
                    busy={busy}
                  >
                    <RefreshCw />
                  </Button>
                  <Button onClick={() => setCreate(true)}>{translate("Add co-admin", "सह-प्रशासक जोड़ें")}</Button>
                </div>
              </div>
              <Table
                rows={[...serverUsers].sort(
                  (a, b) =>
                    Number(b.approval_status === "PENDING") - Number(a.approval_status === "PENDING"),
                )}
                title={translate("accounts", "खाते")}
                empty={translate("New signups will appear here for review.","नए खाते समीक्षा के लिए यहाँ दिखेंगे।")}
                filter={(u) => u.approval_status}
                columns={[
                  {
                    label: translate("Name", "नाम"),
                    value: (u) => u.full_name + " " + u.email,
                    render: (u) => (
                      <>
                        <strong>{u.full_name}</strong>
                        <p>{u.email}</p>
                        <small>{u.email_verified ? translate("Verified email", "सत्यापित ईमेल") : translate("Unverified email", "असत्यापित ईमेल")}</small>
                      </>
                    ),
                  },
                  {
                    label: translate("Role", "भूमिका"),
                    value: (u) => u.role,
                    render: (u) => (
                      <>
                        {u.role.replace("_", " ")}
                        <p>{u.organisation_name}</p>
                      </>
                    ),
                  },
                  {
                    label: translate("Status", "स्थिति"),
                    value: (u) => u.approval_status,
                    render: (u) => <StatusPill status={u.approval_status} />,
                  },
                  {
                    label: translate("Actions", "कार्रवाई"),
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
                            {translate("Approve User", "मंज़ूरी दें")}
                          </Button>
                        )}
                        {u.role !== "admin" && u.approval_status !== "SUSPENDED" ? (
                          <Confirm
                            title={translate("Suspend access?", "पहुँच रोकें?")}
                            detail={"This will suspend " + u.email + "."}
                            onConfirm={() =>
                              void action(
                                () =>
                                  approveUserAccount(u.id, "SUSPENDED", "Suspended by Admin console"),
                                "Suspended " + u.email + ".",
                              )
                            }
                          >
                            {translate("Suspend", "निलंबित करें")}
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
                title={translate("Accounts by role", "भूमिका के अनुसार खाते")}
                entries={[...new Set(serverUsers.map((u) => u.role))].map((r) => [
                  r.replace("_", " "),
                  serverUsers.filter((u) => u.role === r).length,
                ])}
              />
            </Card>
            {create && (
              <Modal title={translate("Add co-admin", "सह-प्रशासक जोड़ें")} onClose={() => setCreate(false)}>
                <p>{translate("This account will have full administrator access.", "इस खाते को प्रशासन की पूरी पहुँच मिलेगी।")}</p>
                {error && <Toast tone="danger">{error}</Toast>}
                <form className="stack" onSubmit={handleCreateAdmin}>
                  <Input
                    required
                    label={translate("Full name", "पूरा नाम")}
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                  />
                  <Input
                    type="email"
                    label={translate("Email", "ईमेल")}
                    value={newAdminEmail}
                    required
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                  />
                  <Input
                    type="password"
                    autoComplete="new-password"
                    label={translate("Password (min 8 characters)", "पासवर्ड (कम से कम 8 अक्षर)")}
                    required
                    minLength={8}
                    value={newAdminPassword}
                    onChange={(e) => setNewAdminPassword(e.target.value)}
                  />
                  <Button type="submit">{translate("Confirm admin access", "प्रशासक पहुँच की पुष्टि करें")}</Button>
                </form>
              </Modal>
            )}
          </>
        )}
        {section === "orgs" && (
          <Card className="stack">
            <h2>{translate("Organisation verification", "संस्था सत्यापन")}</h2>
            <Table
              title={translate("organisations", "संस्थाएँ")}
              rows={registry}
              empty={translate("Registered organisations will appear here.","पंजीकृत संस्थाएँ यहाँ दिखेंगी।")}
              filter={(o) => o.status}
              columns={[
                { label: translate("Organisation", "संस्था"), value: (o) => o.name },
                { label: translate("Role", "भूमिका"), value: (o) => o.role },
                { label: translate("Source", "स्रोत"), value: (o) => (o.server ? "Server" : "Local") },
                {
                  label: translate("Status", "स्थिति"),
                  value: (o) => o.status,
                  render: (o) => <StatusPill status={o.status} />,
                },
                {
                  label: translate("Actions", "कार्रवाई"),
                  value: () => "",
                  render: (o) => (
                    <div className="actions">
                      <Button onClick={() => verify(o, "VERIFIED")}>{translate("Verify", "सत्यापित करें")}</Button>
                      <Confirm
                        title={translate("Suspend organisation?", "संस्था निलंबित करें?")}
                        detail={o.name}
                        onConfirm={() => verify(o, "SUSPENDED")}
                      >
                        {translate("Suspend", "निलंबित करें")}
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
              <h2>{translate("Donation batches", "दान के बैच")}</h2>
              <Table
                rows={inventory}
                title={translate("batches", "बैच")}
                empty={translate("New donations will appear here.","नए दान यहाँ दिखेंगे।")}
                filter={(b) => b.status}
                columns={[
                  { label: translate("Code", "कोड"), value: (b) => b.code },
                  { label: translate("Food", "भोजन"), value: (b) => b.name },
                  { label: translate("Remaining", "शेष"), value: (b) => b.portions },
                  { label: translate("Source", "स्रोत"), value: (b) => b.source },
                  {
                    label: translate("Status", "स्थिति"),
                    value: (b) => b.status,
                    render: (b) => <StatusPill status={b.status} />,
                  },
                ]}
              />
            </Card>
            <Card className="stack">
              <div className="row">
                <h2>{translate("Transport & funding", "परिवहन और निधि")}</h2>
                <Link to="/sponsor" className="text-link">
                  {translate("Open sponsor ledger", "प्रायोजक का बहीखाता खोलें")}
                </Link>
              </div>
              {funds.map((f) => (
                <div key={f.id} className="row">
                  <span>{f.sponsorName}</span>
                  <strong>₹{(f.availablePaise / 100).toFixed(2)} {translate("available", "उपलब्ध")}</strong>
                </div>
              ))}
              {jobs.map((j) => (
                <div className="row" key={j.id}>
                  {j.driverName} · {j.distanceKm} {translate("km", "किमी")} <StatusPill status={j.status} />
                </div>
              ))}
              {serverJobs.map((j) => (
                <div className="row" key={j.id}>
                  {j.batch_code} · {j.distance_km} {translate("km", "किमी")} <StatusPill status={j.status} />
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
                <h2>{translate("Safety rules (", "सुरक्षा नियम (")}{safetyRules.version})</h2>
              </div>
              <p className="rounded-xl border border-soft tint-warning p-3 text-xs color-warning">
                {translate("Labelled pilot/demo defaults — review against FSSAI Recovery and Distribution of Surplus Food Regulations, 2019 and a qualified food-safety professional.", "पायलट के नियमों की जाँच FSSAI के अतिरिक्त भोजन वितरण नियम 2019 और खाद्य सुरक्षा विशेषज्ञ के साथ करें।")}
              </p>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="font-semibold">
                  {translate("Cooked Staples Window (min)", "पका भोजन (मिनट)")}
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
                  {translate("High-Risk Cooked Window (min)", "अधिक जोखिम वाला भोजन (मिनट)")}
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
                  {translate("Min Logistics Buffer (min)", "परिवहन के लिए न्यूनतम अतिरिक्त समय (मिनट)")}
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
                  {translate("Anomaly Multiplier (x max)", "असामान्य मात्रा का गुणक")}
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
                <h2>{translate("Match weights", "मिलान के भार")}</h2>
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
                title={translate("Save rules to the server?", "सर्वर पर नियम सहेजें?")}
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
                {translate("Save rules & weights", "नियम और भार सहेजें")}
              </Confirm>
            </Card>
          </div>
        )}
        {section === "audit" && (
          <Card className="stack">
            <h2>{translate("Audit trail", "गतिविधि रिकॉर्ड")}</h2>
            <Table
              title={translate("events", "गतिविधियाँ")}
              rows={audit}
              empty={translate("Changes to accounts and donations will appear here.","खातों और दान में बदलाव यहाँ दिखेंगे।")}
              columns={[
                {
                  label: translate("Time (IST)", "समय (भारतीय)"),
                  value: (e) => e.time,
                  render: (e) => new Date(e.time).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
                },
                { label: translate("Action", "कार्रवाई"), value: (e) => e.action },
                { label: translate("Actor", "दर्जकर्ता"), value: (e) => e.actor },
                { label: translate("Entity", "विषय"), value: (e) => e.entity },
                { label: translate("Detail", "विवरण"), value: (e) => e.detail },
              ]}
            />
          </Card>
        )}
      </div>
    </>
  );
}
