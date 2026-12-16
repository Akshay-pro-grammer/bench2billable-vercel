import React, { useCallback, useEffect, useState } from "react";
import {
  BriefcaseBusiness,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";

import { aiApi, jobApi, profileApi } from "../api/client";
import Navbar from "../components/Navbar";
import ResumeUpload from "../components/ResumeUpload";
import Sidebar from "../components/Sidebar";
import StatCard from "../components/Statcard";
import { useApp } from "../context/AppContext";
import { skillMatcher } from "../utils/skillMatcher";

import "../style/Dash.css";

const AI_PRESETS = [
  "Which open roles match my skills best?",
  "What skill gaps should I close first?",
  "How can I strengthen my profile for upcoming Deloitte projects?",
];

function unwrapList(payload, ...keys) {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") {
    for (const key of keys) {
      if (Array.isArray(payload[key])) return payload[key];
    }
  }
  return [];
}

function getAvailabilityBadgeClass(status) {
  const s = String(status || "BENCH").toUpperCase();
  if (s === "ALLOCATED") return "badge-green";
  if (s === "SHORTLISTED") return "badge-amber";
  if (s === "UNAVAILABLE") return "badge-red";
  return "badge-blue";
}

function getAppStatusBadgeClass(status) {
  const s = String(status || "SUBMITTED").toUpperCase();
  if (s === "ACCEPTED" || s === "SHORTLISTED") return "badge-green";
  if (s === "REJECTED") return "badge-red";
  if (s === "WITHDRAWN") return "badge-slate";
  return "badge-blue";
}

export default function EmployeeDashboard() {
  const { user } = useApp();

  const [page, setPage] = useState("Dashboard");
  const [loading, setLoading] = useState(true);
  const [profileMissing, setProfileMissing] = useState(false);
  const [profile, setProfile] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [banner, setBanner] = useState({ text: "", type: "" });

  // Profile edit form state
  const [formState, setFormState] = useState({
    fullName: "",
    designation: "",
    location: "",
    skillsText: "",
    selfIntroClaim: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Jobs & Applications interaction state
  const [jobSearch, setJobSearch] = useState("");
  const [coverNotes, setCoverNotes] = useState({});
  const [busyJobId, setBusyJobId] = useState("");
  const [busyAppId, setBusyAppId] = useState("");

  // Employee AI Career Assistant state
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResponse, setAiResponse] = useState(null);

  const syncFormFromProfile = useCallback(
    (p) => {
      setFormState({
        fullName: p?.fullName || user?.fullName || "",
        designation: p?.designation || "Consultant",
        location: p?.location || "India",
        skillsText: Array.isArray(p?.skills) ? p.skills.join(", ") : "",
        selfIntroClaim: p?.selfIntroClaim || "",
      });
    },
    [user]
  );

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setBanner({ text: "", type: "" });

    const [profRes, jobsRes, appsRes] = await Promise.allSettled([
      profileApi.getMe(),
      jobApi.listJobs(),
      jobApi.myApplications(),
    ]);

    if (profRes.status === "fulfilled") {
      setProfile(profRes.value);
      setProfileMissing(false);
      syncFormFromProfile(profRes.value);
    } else if (profRes.reason?.status === 404) {
      setProfile(null);
      setProfileMissing(true);
      syncFormFromProfile(null);
    } else {
      setBanner({
        text: `Failed to load profile: ${profRes.reason?.message || "Unknown error"}`,
        type: "error",
      });
    }

    if (jobsRes.status === "fulfilled") {
      const list = unwrapList(jobsRes.value, "jobs", "items", "data").filter(
        (j) => String(j.status || "PUBLISHED").toUpperCase() === "PUBLISHED"
      );
      setJobs(list);
    }

    if (appsRes.status === "fulfilled") {
      setApplications(
        unwrapList(appsRes.value, "applications", "items", "data")
      );
    }

    setLoading(false);
  }, [syncFormFromProfile]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const ensureProfileExists = useCallback(async () => {
    if (profile) return profile;
    const created = await profileApi.createOwn({
      fullName: formState.fullName.trim() || user?.fullName || "Employee",
      designation: formState.designation.trim() || "Consultant",
      location: formState.location.trim() || "India",
      selfIntroClaim: formState.selfIntroClaim.trim() || undefined,
      skills: formState.skillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setProfile(created);
    setProfileMissing(false);
    syncFormFromProfile(created);
    return created;
  }, [formState, profile, syncFormFromProfile, user]);

  const handleInitProfile = async () => {
    setBanner({ text: "", type: "" });
    try {
      await ensureProfileExists();
      setBanner({
        text: "Bench profile initialized! Upload a resume or add skills to index vectors.",
        type: "success",
      });
    } catch (err) {
      setBanner({ text: err.message, type: "error" });
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setBanner({ text: "", type: "" });
    setSavingProfile(true);
    try {
      if (!profile) {
        await ensureProfileExists();
      }
      const skills = formState.skillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await profileApi.updateMe({
        fullName: formState.fullName.trim() || user?.fullName || "Employee",
        designation: formState.designation.trim() || "Consultant",
        location: formState.location.trim() || "India",
        selfIntroClaim: formState.selfIntroClaim.trim(),
        skills,
      });
      setProfile(updated);
      setProfileMissing(false);
      syncFormFromProfile(updated);
      setBanner({
        text: "Profile updated and vectors re-indexed in Vector Service (:8084).",
        type: "success",
      });
    } catch (err) {
      setBanner({ text: err.message, type: "error" });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleApply = async (jobId) => {
    setBanner({ text: "", type: "" });
    setBusyJobId(jobId);
    try {
      const note =
        (coverNotes[jobId] || "").trim() ||
        `Interested in ${jobId} based on my verified bench skills.`;
      await jobApi.apply(jobId, note);
      const appsRes = await jobApi.myApplications();
      setApplications(unwrapList(appsRes, "applications", "items", "data"));
      setBanner({
        text: `Application submitted for ${jobId}.`,
        type: "success",
      });
    } catch (err) {
      setBanner({ text: err.message, type: "error" });
    } finally {
      setBusyJobId("");
    }
  };

  const handleWithdraw = async (appId) => {
    setBanner({ text: "", type: "" });
    setBusyAppId(appId);
    try {
      await jobApi.withdrawApplication(appId);
      const appsRes = await jobApi.myApplications();
      setApplications(unwrapList(appsRes, "applications", "items", "data"));
      setBanner({ text: "Application withdrawn.", type: "success" });
    } catch (err) {
      setBanner({ text: err.message, type: "error" });
    } finally {
      setBusyAppId("");
    }
  };

  const runAiAssistant = async (questionText) => {
    const q = (questionText ?? aiQuestion).trim();
    if (!q) return;
    setAiQuestion(q);
    setAiLoading(true);
    setBanner({ text: "", type: "" });
    try {
      const res = await aiApi.employeeAssist(q);
      setAiResponse(res);
    } catch (err) {
      setBanner({ text: `AI Assistant error: ${err.message}`, type: "error" });
    } finally {
      setAiLoading(false);
    }
  };

  const handleAiSubmit = (e) => {
    e.preventDefault();
    runAiAssistant(aiQuestion);
  };

  const employeeSkills = Array.isArray(profile?.skills) ? profile.skills : [];
  const verifiedProjects = Array.isArray(profile?.verifiedProjectNames)
    ? profile.verifiedProjectNames
    : [];
  const availability = profile?.availabilityStatus || "BENCH";
  const processingStatus = profile?.processingStatus || "PENDING";
  const activeApplications = applications.filter(
    (a) => String(a.status || "").toUpperCase() !== "WITHDRAWN"
  );
  const acceptedApp = applications.find(
    (a) => String(a.status || "").toUpperCase() === "ACCEPTED"
  );
  const shortlistedOrAccepted = applications.some((a) =>
    ["SHORTLISTED", "ACCEPTED"].includes(String(a.status || "").toUpperCase())
  );
  const isBillable = availability === "ALLOCATED";

  const appByJobId = new Map(applications.map((a) => [a.jobId, a]));

  const filteredJobs = jobs.filter((job) => {
    const q = jobSearch.trim().toLowerCase();
    if (!q) return true;
    const reqSkills =
      job.structuredRequirements?.requiredSkills || job.requiredSkills || [];
    return [
      job.jobId,
      job.title,
      job.department,
      job.description,
      reqSkills.join(", "),
    ]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  });

  const renderProjectsPanel = () => (
    <div className="dashboard-panel">
      <div className="panel-heading">
        <div>
          <h2>Published Open Projects</h2>
          <p className="panel-subtitle">
            Browse live opportunities from Job Service (:8083) and submit your
            application.
          </p>
        </div>

        <div className="row-actions">
          <div className="dashboard-search">
            <Search size={16} />
            <input
              type="text"
              value={jobSearch}
              onChange={(e) => setJobSearch(e.target.value)}
              placeholder="Search title, skill, department..."
            />
          </div>
          <button
            type="button"
            className="dashboard-secondary btn-sm"
            onClick={loadWorkspace}
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>
      </div>

      {filteredJobs.length === 0 ? (
        <div className="allocation-empty">
          <BriefcaseBusiness size={36} />
          <h3>No matching published jobs</h3>
          <p>
            Try clearing the search filter or ask a manager to publish a role.
          </p>
        </div>
      ) : (
        <div className="project-list">
          {filteredJobs.map((job) => {
            const reqSkills =
              job.structuredRequirements?.requiredSkills ||
              job.requiredSkills ||
              [];
            const overlap = skillMatcher(employeeSkills, reqSkills);
            const existingApp = appByJobId.get(job.jobId);
            const appStatus = existingApp
              ? String(existingApp.status || "").toUpperCase()
              : "";

            return (
              <div className="project-card" key={job.jobId}>
                <div>
                  <div className="project-header">
                    <div>
                      <h3>{job.title}</h3>
                      <div className="project-meta">
                        {job.jobId} · {job.department || "Delivery"} ·{" "}
                        {job.durationMonths || 6} mo ·{" "}
                        {job.openPositions || 1} pos
                      </div>
                    </div>
                    <span className="match-badge">{overlap}% Skill Overlap</span>
                  </div>

                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${Math.min(100, overlap)}%` }}
                    />
                  </div>

                  <p>{job.description || job.requirementsText}</p>

                  {reqSkills.length > 0 && (
                    <div className="skill-list">
                      {reqSkills.map((sk) => (
                        <span className="skill-tag" key={sk}>
                          {sk}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  {existingApp ? (
                    <div
                      className="row-actions"
                      style={{ justifyContent: "space-between", marginTop: 8 }}
                    >
                      <span
                        className={`badge-pill ${getAppStatusBadgeClass(
                          appStatus
                        )}`}
                      >
                        Application: {appStatus}
                      </span>
                      <button
                        type="button"
                        className="dashboard-text-link"
                        onClick={() => setPage("Applications")}
                      >
                        View in Applications →
                      </button>
                    </div>
                  ) : (
                    <div style={{ marginTop: 10 }}>
                      <input
                        type="text"
                        placeholder="Optional cover note..."
                        value={coverNotes[job.jobId] || ""}
                        onChange={(e) =>
                          setCoverNotes((prev) => ({
                            ...prev,
                            [job.jobId]: e.target.value,
                          }))
                        }
                        style={{ marginBottom: 10 }}
                      />
                      <button
                        type="button"
                        className="dashboard-action"
                        style={{ width: "100%" }}
                        disabled={busyJobId === job.jobId || isBillable}
                        onClick={() => handleApply(job.jobId)}
                      >
                        {busyJobId === job.jobId
                          ? "Applying..."
                          : isBillable
                          ? "Currently Allocated"
                          : "Apply for Project"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderAiAssistant = () => (
    <div className="dashboard-panel">
      <div className="panel-heading">
        <div>
          <h2>Employee AI Career Assistant</h2>
          <p className="panel-subtitle">
            Grounded strictly on your live Bench Profile and open published roles
            via Gateway (:8080) + Document-AI (:8085).
          </p>
        </div>
        {aiResponse?.providerMode && (
          <span className="badge-pill badge-blue">
            Provider: {aiResponse.providerMode}
          </span>
        )}
      </div>

      <div className="ai-box">
        <div className="ai-presets">
          {AI_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className="dashboard-secondary btn-sm"
              disabled={aiLoading}
              onClick={() => runAiAssistant(preset)}
            >
              {preset}
            </button>
          ))}
        </div>

        <form className="ai-question-form" onSubmit={handleAiSubmit}>
          <input
            type="text"
            value={aiQuestion}
            onChange={(e) => setAiQuestion(e.target.value)}
            placeholder="Ask about matching jobs, skill gaps, or suggested next steps..."
            required
          />
          <button
            type="submit"
            className="dashboard-action"
            disabled={aiLoading}
          >
            <Sparkles size={15} />
            {aiLoading ? "Thinking..." : "Ask AI"}
          </button>
        </form>

        {aiResponse && (
          <div>
            <div className="ai-answer">{aiResponse.answer}</div>

            <div className="ai-meta-grid">
              <div className="parsed-subcard">
                <h4>Matched Skills</h4>
                {aiResponse.matchedSkills?.length ? (
                  <div className="skill-list">
                    {aiResponse.matchedSkills.map((sk) => (
                      <span className="skill-tag" key={sk}>
                        {sk}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="muted-text">None listed.</p>
                )}
              </div>

              <div className="parsed-subcard">
                <h4>Skill Gaps</h4>
                {aiResponse.skillGaps?.length ? (
                  <div className="skill-list">
                    {aiResponse.skillGaps.map((sk) => (
                      <span className="skill-tag skill-tag-warn" key={sk}>
                        {sk}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="muted-text">No critical gaps identified.</p>
                )}
              </div>
            </div>

            <div className="parsed-subcard" style={{ marginTop: 14 }}>
              <h4>Suggested Actions &amp; Cited Jobs</h4>
              {aiResponse.suggestedActions?.length ? (
                <ul className="ai-actions-list">
                  {aiResponse.suggestedActions.map((act, idx) => (
                    <li key={idx}>{act}</li>
                  ))}
                </ul>
              ) : (
                <p className="muted-text">No additional actions suggested.</p>
              )}

              {aiResponse.citedJobIds?.length > 0 && (
                <div className="skill-list" style={{ marginTop: 10 }}>
                  {aiResponse.citedJobIds.map((jid) => (
                    <button
                      type="button"
                      key={jid}
                      className="dashboard-secondary btn-sm"
                      onClick={() => {
                        setJobSearch(jid);
                        setPage("Projects");
                      }}
                    >
                      Cited Role: {jid} →
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  let content;
  if (loading) {
    content = (
      <div className="dashboard-panel">
        <p className="muted-text">Loading your live Bench2Billable workspace...</p>
      </div>
    );
  } else {
    switch (page) {
      case "My Profile":
        content = (
          <div className="dashboard-panel">
            <div className="panel-heading">
              <div>
                <h2>My Bench Profile</h2>
                <p className="panel-subtitle">
                  Update your profile details and skills. Saving automatically
                  re-indexes vectors in Vector Service (:8084).
                </p>
              </div>
              <div className="row-actions">
                <span
                  className={`badge-pill ${getAvailabilityBadgeClass(
                    availability
                  )}`}
                >
                  {availability}
                </span>
                <span
                  className={`badge-pill ${
                    profile?.isVerified ? "badge-green" : "badge-slate"
                  }`}
                >
                  {profile?.isVerified ? "Verified" : "Unverified"}
                </span>
              </div>
            </div>

            <form className="profile-form" onSubmit={handleSaveProfile}>
              <label htmlFor="emp-fullname">
                Full Name
                <input
                  id="emp-fullname"
                  type="text"
                  value={formState.fullName}
                  onChange={(e) =>
                    setFormState({ ...formState, fullName: e.target.value })
                  }
                  required
                />
              </label>

              <label htmlFor="emp-id">
                Employee ID
                <input
                  id="emp-id"
                  type="text"
                  readOnly
                  value={profile?.employeeId || user?.employeeId || "—"}
                />
              </label>

              <label htmlFor="emp-designation">
                Designation
                <input
                  id="emp-designation"
                  type="text"
                  value={formState.designation}
                  onChange={(e) =>
                    setFormState({ ...formState, designation: e.target.value })
                  }
                  required
                />
              </label>

              <label htmlFor="emp-location">
                Location
                <input
                  id="emp-location"
                  type="text"
                  value={formState.location}
                  onChange={(e) =>
                    setFormState({ ...formState, location: e.target.value })
                  }
                  required
                />
              </label>

              <label className="profile-form-full" htmlFor="emp-skills">
                Skills (comma-separated)
                <input
                  id="emp-skills"
                  type="text"
                  value={formState.skillsText}
                  onChange={(e) =>
                    setFormState({ ...formState, skillsText: e.target.value })
                  }
                  placeholder="Java, Spring Boot, Kafka, PostgreSQL, Docker"
                />
              </label>

              <label className="profile-form-full" htmlFor="emp-intro">
                Self-Intro / Internal Project Summary
                <textarea
                  id="emp-intro"
                  value={formState.selfIntroClaim}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      selfIntroClaim: e.target.value,
                    })
                  }
                  placeholder="Describe your experience and internal Deloitte projects..."
                />
              </label>

              <div className="form-footer-actions">
                <span className="muted-text">
                  Vector Processing Status: <strong>{processingStatus}</strong>
                </span>
                <button
                  type="submit"
                  className="dashboard-action"
                  disabled={savingProfile}
                >
                  {savingProfile ? "Saving & Indexing..." : "Save & Re-Index"}
                </button>
              </div>
            </form>

            <ResumeUpload
              profile={profile}
              onEnsureProfile={ensureProfileExists}
              onProfileUpdated={(updated) => {
                setProfile(updated);
                setProfileMissing(false);
                syncFormFromProfile(updated);
              }}
            />
          </div>
        );
        break;

      case "Projects":
        content = renderProjectsPanel();
        break;

      case "Applications":
        content = (
          <div className="dashboard-panel">
            <div className="panel-heading">
              <div>
                <h2>My Applications ({applications.length})</h2>
                <p className="panel-subtitle">
                  Track status updates from Project Managers or withdraw active
                  applications.
                </p>
              </div>
              <button
                type="button"
                className="dashboard-secondary btn-sm"
                onClick={loadWorkspace}
              >
                <RefreshCw size={14} />
                Refresh
              </button>
            </div>

            {applications.length === 0 ? (
              <div className="allocation-empty">
                <Clock size={34} />
                <h3>No applications yet</h3>
                <p>
                  Browse Published Projects to apply for an engagement that fits
                  your skills.
                </p>
                <button
                  type="button"
                  className="dashboard-action"
                  style={{ marginTop: 10 }}
                  onClick={() => setPage("Projects")}
                >
                  Browse Open Projects
                </button>
              </div>
            ) : (
              <div className="allocation-employee-list">
                {applications.map((appItem) => {
                  const st = String(appItem.status || "SUBMITTED").toUpperCase();
                  const canWithdraw = ![
                    "WITHDRAWN",
                    "ACCEPTED",
                    "REJECTED",
                  ].includes(st);

                  return (
                    <div className="allocation-employee-card" key={appItem.id}>
                      <div className="allocation-employee-top">
                        <div>
                          <div className="row-actions">
                            <h3 style={{ margin: 0 }}>
                              {appItem.jobTitle || appItem.jobId}
                            </h3>
                            <span
                              className={`badge-pill ${getAppStatusBadgeClass(
                                st
                              )}`}
                            >
                              {st}
                            </span>
                          </div>
                          <p className="project-meta" style={{ marginTop: 6 }}>
                            Application {appItem.id} · Job {appItem.jobId}
                            {appItem.department
                              ? ` · ${appItem.department}`
                              : ""}
                            {appItem.durationMonths
                              ? ` · ${appItem.durationMonths} mo`
                              : ""}
                          </p>
                          {appItem.coverNote && (
                            <p
                              className="muted-text"
                              style={{ margin: "8px 0 0" }}
                            >
                              Note: {appItem.coverNote}
                            </p>
                          )}
                        </div>

                        {canWithdraw && (
                          <button
                            type="button"
                            className="dashboard-danger btn-sm"
                            disabled={busyAppId === appItem.id}
                            onClick={() => handleWithdraw(appItem.id)}
                          >
                            {busyAppId === appItem.id
                              ? "Withdrawing..."
                              : "Withdraw"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
        break;

      case "AI Assistant":
        content = renderAiAssistant();
        break;

      default:
        content = (
          <>
            <div className="dashboard-welcome">
              <div>
                <h1>
                  Welcome back, {profile?.fullName || user?.fullName || "Talent"}!
                </h1>
                <p>
                  {profile?.employeeId || user?.employeeId || "—"} ·{" "}
                  {profile?.designation || "Consultant"} ·{" "}
                  {profile?.location || "India"}
                </p>
              </div>
              <div className="welcome-badges">
                <span
                  className={`badge-pill ${getAvailabilityBadgeClass(
                    availability
                  )}`}
                >
                  {availability}
                </span>
                <span
                  className={`badge-pill ${
                    profile?.isVerified ? "badge-green" : "badge-slate"
                  }`}
                >
                  <ShieldCheck size={13} />
                  {profile?.isVerified ? "Verified Deloitte" : "Unverified"}
                </span>
                <span
                  className={`badge-pill ${
                    processingStatus === "COMPLETED"
                      ? "badge-green"
                      : "badge-amber"
                  }`}
                >
                  Vector: {processingStatus}
                </span>
              </div>
            </div>

            <div className="stats-grid">
              <StatCard
                title="Availability"
                value={availability}
                icon={UserRound}
                description={
                  isBillable
                    ? "Currently allocated to a billable project"
                    : "Eligible for AI job recommendations"
                }
              />
              <StatCard
                title="Published Jobs"
                value={jobs.length}
                icon={BriefcaseBusiness}
                description="Open project requisitions ready for applications"
              />
              <StatCard
                title="Active Applications"
                value={activeApplications.length}
                icon={Clock}
                description={`${applications.length} total submissions tracked`}
              />
              <StatCard
                title="Indexed Skills"
                value={employeeSkills.length}
                icon={CheckCircle2}
                description={
                  verifiedProjects.length > 0
                    ? `${verifiedProjects.length} verified internal project(s)`
                    : "Upload resume to verify internal projects"
                }
              />
            </div>

            {/* ALLOCATION JOURNEY */}
            <div className="dashboard-panel">
              <h2>Allocation Journey</h2>
              <p>Track your progress from bench to billable deployment.</p>

              <div className="allocation-journey">
                {[
                  {
                    title: "Profile & Vectors",
                    completed: Boolean(profile) && processingStatus === "COMPLETED",
                  },
                  {
                    title: "Applied",
                    completed: activeApplications.length > 0,
                  },
                  {
                    title: "Shortlisted",
                    completed:
                      availability === "SHORTLISTED" ||
                      shortlistedOrAccepted ||
                      isBillable,
                  },
                  {
                    title: "Billable",
                    completed: isBillable,
                  },
                ].map((step, index) => (
                  <div
                    className={`journey-step ${
                      step.completed ? "completed" : ""
                    }`}
                    key={step.title}
                  >
                    <div className="journey-circle">
                      {step.completed ? "✓" : index + 1}
                    </div>
                    <h4>{step.title}</h4>
                  </div>
                ))}
              </div>

              <div className="journey-message">
                {isBillable
                  ? "Congratulations! Your availability status is ALLOCATED on a billable engagement."
                  : activeApplications.length > 0
                  ? "You have active applications awaiting or undergoing manager review."
                  : "You are currently on bench. Keep your resume indexed and explore open projects."}
              </div>
            </div>

            {/* CURRENT PROFILE & ALLOCATION SNAPSHOT */}
            <div className="dashboard-panel">
              <div className="panel-heading">
                <div>
                  <h2>Bench Profile &amp; Skills Snapshot</h2>
                  <p className="panel-subtitle">
                    {acceptedApp
                      ? `Accepted role: ${acceptedApp.jobTitle || acceptedApp.jobId}`
                      : "Your skills and verified projects power semantic job matching."}
                  </p>
                </div>
                <div className="row-actions">
                  <button
                    type="button"
                    className="dashboard-secondary btn-sm"
                    onClick={() => setPage("My Profile")}
                  >
                    Edit Profile / Resume
                  </button>
                  <button
                    type="button"
                    className="dashboard-action btn-sm"
                    onClick={() => setPage("AI Assistant")}
                  >
                    <Sparkles size={14} />
                    Ask Career AI
                  </button>
                </div>
              </div>

              <div className="current-allocation">
                <div className="allocation-icon">
                  <BriefcaseBusiness size={28} />
                </div>
                <div className="allocation-details" style={{ flex: 1 }}>
                  <h3>
                    {acceptedApp
                      ? acceptedApp.jobTitle || acceptedApp.jobId
                      : isBillable
                      ? "Allocated to Billable Project"
                      : "Available on Bench"}
                  </h3>
                  <p>
                    {profile?.selfIntroClaim ||
                      "Add a self-introduction or upload your resume in My Profile to enrich semantic matching."}
                  </p>
                  {verifiedProjects.length > 0 && (
                    <div className="skill-list">
                      {verifiedProjects.map((vp) => (
                        <span className="badge-pill badge-green" key={vp}>
                          <CheckCircle2 size={12} />
                          Verified: {vp}
                        </span>
                      ))}
                    </div>
                  )}
                  {employeeSkills.length > 0 && (
                    <div className="skill-list">
                      {employeeSkills.map((sk) => (
                        <span className="skill-tag" key={sk}>
                          {sk}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        );
        break;
    }
  }

  return (
    <div className="dashboard-layout">
      <Navbar />

      <div className="dashboard-body">
        <Sidebar activePage={page} setActivePage={setPage} />

        <main className="dashboard-main">
          {profileMissing && (
            <div className="inline-banner warn" role="status">
              <span>
                No bench profile record exists yet for{" "}
                <strong>{user?.employeeId || user?.email}</strong>.
              </span>
              <button
                type="button"
                className="dashboard-action btn-sm"
                onClick={handleInitProfile}
              >
                Initialize Bench Profile
              </button>
            </div>
          )}

          {banner.text && (
            <div
              className={`inline-banner ${
                banner.type === "error" ? "error" : ""
              }`}
              role="status"
            >
              <span>{banner.text}</span>
              <button
                type="button"
                className="dashboard-text-link"
                onClick={() => setBanner({ text: "", type: "" })}
              >
                Dismiss
              </button>
            </div>
          )}

          {content}
        </main>
      </div>
    </div>
  );
}
