import React, { useCallback, useEffect, useState } from "react";
import {
  BriefcaseBusiness,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";

import { aiApi, jobApi, profileApi } from "../api/client";
import "../style/Dash.css";

const MANAGER_RAG_PRESETS = [
  "compare top 3",
  "Which candidates have verified Deloitte project experience?",
  "Generate 3 interview questions for the top ranked candidate",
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

function getJobBadgeClass(status) {
  const s = String(status || "DRAFT").toUpperCase();
  if (s === "PUBLISHED") return "badge-green";
  if (s === "CLOSED") return "badge-slate";
  return "badge-amber";
}

function getAppBadgeClass(status) {
  const s = String(status || "SUBMITTED").toUpperCase();
  if (s === "ACCEPTED" || s === "SHORTLISTED") return "badge-green";
  if (s === "REJECTED") return "badge-red";
  if (s === "WITHDRAWN") return "badge-slate";
  return "badge-blue";
}

export default function AllocationDemo({
  jobs,
  selectedJobId,
  onSelectJob,
  onRefreshJobs,
  onEmployeeUpdated,
}) {
  const [activeTab, setActiveTab] = useState("recommendations");
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  const [recommendations, setRecommendations] = useState([]);
  const [matchRun, setMatchRun] = useState(null);
  const [recsLoading, setRecsLoading] = useState(false);
  const [runningMatch, setRunningMatch] = useState(false);

  const [applicants, setApplicants] = useState([]);
  const [appsLoading, setAppsLoading] = useState(false);

  const [busyKey, setBusyKey] = useState("");
  const [banner, setBanner] = useState({ text: "", type: "" });

  const [ragQuestion, setRagQuestion] = useState("");
  const [ragLoading, setRagLoading] = useState(false);
  const [ragResponse, setRagResponse] = useState(null);

  const selectedJob = jobs.find((j) => j.jobId === selectedJobId) || null;

  const loadRecommendations = useCallback(async (jobId) => {
    if (!jobId) return;
    setRecsLoading(true);
    try {
      const res = await jobApi.getRecommendations(jobId);
      setMatchRun(res?.matchRun || null);
      setRecommendations(
        unwrapList(res, "recommendations", "results", "candidates", "items")
      );
    } catch (err) {
      if (err.status !== 404) {
        setBanner({ text: err.message, type: "error" });
      }
      setRecommendations([]);
      setMatchRun(null);
    } finally {
      setRecsLoading(false);
    }
  }, []);

  const loadApplicants = useCallback(async (jobId) => {
    if (!jobId) return;
    setAppsLoading(true);
    try {
      const res = await jobApi.jobApplications(jobId);
      setApplicants(unwrapList(res, "applications", "items", "data"));
    } catch (err) {
      setBanner({ text: err.message, type: "error" });
      setApplicants([]);
    } finally {
      setAppsLoading(false);
    }
  }, []);

  useEffect(() => {
    setBanner({ text: "", type: "" });
    setRagResponse(null);
    setRecommendations([]);
    setApplicants([]);
    setMatchRun(null);
    if (!selectedJobId) {
      return;
    }
    loadRecommendations(selectedJobId);
    loadApplicants(selectedJobId);
  }, [selectedJobId, loadRecommendations, loadApplicants]);

  const handleRunMatching = async () => {
    if (!selectedJobId) return;
    setRunningMatch(true);
    setBanner({ text: "", type: "" });
    try {
      const res = await jobApi.runRecommendations(selectedJobId, {
        topK: 10,
        verifiedOnly,
      });
      setMatchRun(res?.matchRun || null);
      setRecommendations(
        unwrapList(res, "recommendations", "results", "candidates", "items")
      );
      if (res?.warning) {
        setBanner({ text: res.warning, type: "error" });
      } else {
        setBanner({
          text: "AI Vector Recommendations computed (Skills 50% / Projects 35% / Exp 15% + +0.08 Verified Boost).",
          type: "success",
        });
      }
    } catch (err) {
      setBanner({ text: err.message, type: "error" });
    } finally {
      setRunningMatch(false);
    }
  };

  const handleAvailabilityChange = async (employeeId, targetStatus) => {
    setBusyKey(`avail-${employeeId}`);
    setBanner({ text: "", type: "" });
    try {
      await profileApi.updateAvailability(employeeId, targetStatus);
      setBanner({
        text: `Updated ${employeeId} availability to ${targetStatus}.`,
        type: "success",
      });
      await loadRecommendations(selectedJobId);
      if (onEmployeeUpdated) onEmployeeUpdated();
    } catch (err) {
      setBanner({ text: err.message, type: "error" });
    } finally {
      setBusyKey("");
    }
  };

  const handleApplicationStatus = async (appItem, targetStatus) => {
    const appId = appItem.id;
    const empId = appItem.employeeProfileId;
    const availabilityByDecision = {
      SHORTLISTED: "SHORTLISTED",
      ACCEPTED: "ALLOCATED",
      REJECTED: "BENCH",
    };

    setBusyKey(`app-${appId}`);
    setBanner({ text: "", type: "" });
    try {
      await jobApi.updateApplicationStatus(appId, targetStatus);
      setApplicants((prev) =>
        prev.map((item) =>
          item.id === appId ? { ...item, status: targetStatus } : item
        )
      );
      const nextAvailability = availabilityByDecision[targetStatus];
      let availNote = "";
      if (nextAvailability && empId) {
        try {
          await profileApi.updateAvailability(empId, nextAvailability);
          availNote = ` Employee ${empId} status updated to ${nextAvailability}.`;
        } catch (availErr) {
          availNote = ` (Note: could not update profile availability: ${availErr.message})`;
        }
      }
      setBanner({
        text: `Application ${appId} marked as ${targetStatus}.${availNote}`,
        type: "success",
      });
      await Promise.all([
        loadApplicants(selectedJobId),
        loadRecommendations(selectedJobId),
      ]);
      if (nextAvailability && onEmployeeUpdated) {
        onEmployeeUpdated();
      }
    } catch (err) {
      setBanner({ text: err.message, type: "error" });
    } finally {
      setBusyKey("");
    }
  };

  const handleJobLifecycle = async (action) => {
    if (!selectedJobId) return;
    setBusyKey(`job-${action}`);
    setBanner({ text: "", type: "" });
    try {
      if (action === "publish") {
        await jobApi.publishJob(selectedJobId);
        setBanner({
          text: `Job ${selectedJobId} published & indexed in Vector DB (:8084).`,
          type: "success",
        });
      } else {
        await jobApi.closeJob(selectedJobId);
        setBanner({ text: `Job ${selectedJobId} closed.`, type: "success" });
      }
      if (onRefreshJobs) await onRefreshJobs();
    } catch (err) {
      setBanner({ text: err.message, type: "error" });
    } finally {
      setBusyKey("");
    }
  };

  const runManagerRag = async (questionText) => {
    if (!selectedJobId) return;
    const q = (questionText ?? ragQuestion).trim();
    if (!q) return;
    setRagQuestion(q);
    setRagLoading(true);
    setBanner({ text: "", type: "" });
    try {
      const res = await aiApi.jobRag(selectedJobId, q);
      setRagResponse(res);
    } catch (err) {
      setBanner({ text: `Job RAG error: ${err.message}`, type: "error" });
    } finally {
      setRagLoading(false);
    }
  };

  const reqSkills =
    selectedJob?.structuredRequirements?.requiredSkills ||
    selectedJob?.requiredSkills ||
    [];

  return (
    <div className="manager-workspace-grid">
      {/* Left column: Requisition selector */}
      <div className="dashboard-panel" style={{ marginBottom: 0 }}>
        <div className="panel-heading">
          <div>
            <h2>Requisitions ({jobs.length})</h2>
            <p className="panel-subtitle">Select a job to match &amp; review.</p>
          </div>
          <button
            type="button"
            className="dashboard-secondary btn-sm"
            onClick={onRefreshJobs}
          >
            <RefreshCw size={13} />
          </button>
        </div>

        {jobs.length === 0 ? (
          <p className="muted-text">
            No jobs created yet. Use Projects to create a requisition.
          </p>
        ) : (
          <div className="job-sidebar-list">
            {jobs.map((job) => (
              <button
                key={job.jobId}
                type="button"
                className={`job-selector-item ${
                  job.jobId === selectedJobId ? "selected" : ""
                }`}
                onClick={() => onSelectJob(job.jobId)}
              >
                <div
                  className="row-actions"
                  style={{ justifyContent: "space-between", marginBottom: 4 }}
                >
                  <strong style={{ fontSize: 13.5, color: "#171a1e" }}>
                    {job.title}
                  </strong>
                  <span
                    className={`badge-pill ${getJobBadgeClass(job.status)}`}
                  >
                    {job.status}
                  </span>
                </div>
                <div className="project-meta">
                  {job.jobId} · {job.department}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right column: Selected job workspace */}
      <div className="allocation-demo">
        {banner.text && (
          <div
            className={`inline-banner ${
              banner.type === "error" ? "error" : ""
            }`}
            style={{ marginBottom: 0 }}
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

        {!selectedJob ? (
          <div className="dashboard-panel">
            <div className="allocation-empty">
              <BriefcaseBusiness size={38} />
              <h3>Select a project requisition</h3>
              <p>
                Choose a job on the left to run AI vector matching, manage
                employee applications, or ask the Manager RAG Assistant.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Job Overview Card */}
            <div className="dashboard-panel" style={{ marginBottom: 0 }}>
              <div className="panel-heading">
                <div>
                  <div className="row-actions">
                    <h2 style={{ margin: 0 }}>{selectedJob.title}</h2>
                    <span
                      className={`badge-pill ${getJobBadgeClass(
                        selectedJob.status
                      )}`}
                    >
                      {selectedJob.status}
                    </span>
                  </div>
                  <p className="panel-subtitle" style={{ marginTop: 4 }}>
                    {selectedJob.jobId} · {selectedJob.department}
                  </p>
                </div>

                <div className="row-actions">
                  {selectedJob.status === "DRAFT" && (
                    <button
                      type="button"
                      className="dashboard-action btn-sm"
                      disabled={busyKey === "job-publish"}
                      onClick={() => handleJobLifecycle("publish")}
                    >
                      {busyKey === "job-publish"
                        ? "Publishing..."
                        : "Publish Job"}
                    </button>
                  )}
                  {selectedJob.status === "PUBLISHED" && (
                    <button
                      type="button"
                      className="dashboard-danger btn-sm"
                      disabled={busyKey === "job-close"}
                      onClick={() => handleJobLifecycle("close")}
                    >
                      {busyKey === "job-close" ? "Closing..." : "Close Job"}
                    </button>
                  )}
                </div>
              </div>

              <p style={{ margin: "0 0 10px" }}>
                {selectedJob.description || selectedJob.requirementsText}
              </p>

              <div className="allocation-info-grid">
                <div className="allocation-info-card">
                  <BriefcaseBusiness size={18} />
                  <span>Department</span>
                  <strong>{selectedJob.department}</strong>
                </div>
                <div className="allocation-info-card">
                  <Clock size={18} />
                  <span>Duration</span>
                  <strong>{selectedJob.durationMonths} Months</strong>
                </div>
                <div className="allocation-info-card">
                  <Users size={18} />
                  <span>Open Positions</span>
                  <strong>{selectedJob.openPositions}</strong>
                </div>
                <div className="allocation-info-card">
                  <UserCheck size={18} />
                  <span>Applicants</span>
                  <strong>{applicants.length}</strong>
                </div>
              </div>

              {reqSkills.length > 0 && (
                <div>
                  <strong style={{ fontSize: 13 }}>Required Skills</strong>
                  <div className="skill-list">
                    {reqSkills.map((sk) => (
                      <span className="skill-tag" key={sk}>
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Strictly Separated Tabs: AI Vector Recommendations vs Employee Applications */}
            <div className="dashboard-panel" style={{ marginBottom: 0 }}>
              <div className="subtabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "recommendations"}
                  className={`subtab ${
                    activeTab === "recommendations" ? "active" : ""
                  }`}
                  onClick={() => setActiveTab("recommendations")}
                >
                  AI Vector Recommendations ({recommendations.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "applications"}
                  className={`subtab ${
                    activeTab === "applications" ? "active" : ""
                  }`}
                  onClick={() => setActiveTab("applications")}
                >
                  Employee Applications ({applicants.length})
                </button>
              </div>

              {activeTab === "recommendations" ? (
                <div>
                  <div className="allocation-match-criteria">
                    <div>
                      <strong>Weighted Vector Formula:</strong> Skills (50%) ·
                      Projects (35%) · Experience (15%) +{" "}
                      <strong>+0.08 Verified Boost</strong>
                      {matchRun?.completedAt && (
                        <div className="project-meta" style={{ marginTop: 4 }}>
                          Latest Run: {matchRun.id}
                        </div>
                      )}
                    </div>

                    <div className="row-actions">
                      <label
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 12.5,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={verifiedOnly}
                          onChange={(e) => setVerifiedOnly(e.target.checked)}
                        />
                        Verified Only
                      </label>
                      <button
                        type="button"
                        className="dashboard-action btn-sm"
                        disabled={
                          runningMatch || selectedJob.status === "CLOSED"
                        }
                        onClick={handleRunMatching}
                      >
                        <Sparkles size={14} />
                        {runningMatch
                          ? "Running Vector Match..."
                          : "Run AI Matching"}
                      </button>
                    </div>
                  </div>

                  {recsLoading && recommendations.length === 0 ? (
                    <p className="muted-text">Loading AI recommendations...</p>
                  ) : recommendations.length === 0 ? (
                    <div className="allocation-empty">
                      <Users size={34} />
                      <h3>No AI recommendations yet</h3>
                      <p>
                        Click <strong>Run AI Matching</strong> to rank eligible
                        bench candidates via Vector Service (:8084).
                      </p>
                    </div>
                  ) : (
                    <div className="allocation-employee-list">
                      {recommendations.map((rec, idx) => {
                        const empId =
                          rec.employeeId || rec.employeeProfileId || "—";
                        const finalScore = Number(rec.finalScore ?? 0);
                        const skillsScore = Number(rec.skillsScore ?? 0);
                        const projectsScore = Number(rec.projectsScore ?? 0);
                        const expScore = Number(rec.experienceScore ?? 0);
                        const verified = Boolean(
                          rec.isVerified ?? rec.isVerifiedSnapshot
                        );
                        const boost = Number(
                          rec.verifiedBoost ?? (verified ? 0.08 : 0)
                        );
                        const candSkills = Array.isArray(rec.skills)
                          ? rec.skills
                          : [];

                        return (
                          <div
                            className="allocation-employee-card"
                            key={`${empId}-${idx}`}
                          >
                            <div className="allocation-employee-top">
                              <div className="allocation-employee-identity">
                                <div className="allocation-rank">
                                  #{rec.rank ?? idx + 1}
                                </div>
                                <div>
                                  <div className="row-actions">
                                    <h3 style={{ margin: 0 }}>
                                      {rec.fullName || empId}
                                    </h3>
                                    <span className="badge-pill badge-blue">
                                      {rec.availabilityStatus || "BENCH"}
                                    </span>
                                    {verified && (
                                      <span className="badge-pill badge-green">
                                        <ShieldCheck size={12} />
                                        Verified (+0.08)
                                      </span>
                                    )}
                                  </div>
                                  <p>
                                    {empId}
                                    {rec.designation
                                      ? ` · ${rec.designation}`
                                      : ""}
                                    {rec.location ? ` · ${rec.location}` : ""}
                                  </p>
                                </div>
                              </div>

                              <div className="allocation-match-score">
                                <strong>
                                  {(finalScore * 100).toFixed(1)}%
                                </strong>
                                <span>
                                  Final Score ({finalScore.toFixed(4)})
                                </span>
                              </div>
                            </div>

                            <div className="score-breakdown-grid">
                              <div className="score-box">
                                <div className="score-box-top">
                                  <span>Skills (50%)</span>
                                  <strong>
                                    {(skillsScore * 100).toFixed(0)}%
                                  </strong>
                                </div>
                                <div className="score-bar-track">
                                  <div
                                    className="score-bar-fill"
                                    style={{
                                      width: `${Math.min(
                                        100,
                                        Math.max(0, skillsScore * 100)
                                      )}%`,
                                    }}
                                  />
                                </div>
                              </div>

                              <div className="score-box">
                                <div className="score-box-top">
                                  <span>Projects (35%)</span>
                                  <strong>
                                    {(projectsScore * 100).toFixed(0)}%
                                  </strong>
                                </div>
                                <div className="score-bar-track">
                                  <div
                                    className="score-bar-fill"
                                    style={{
                                      width: `${Math.min(
                                        100,
                                        Math.max(0, projectsScore * 100)
                                      )}%`,
                                    }}
                                  />
                                </div>
                              </div>

                              <div className="score-box">
                                <div className="score-box-top">
                                  <span>Experience (15%)</span>
                                  <strong>
                                    {(expScore * 100).toFixed(0)}%
                                  </strong>
                                </div>
                                <div className="score-bar-track">
                                  <div
                                    className="score-bar-fill"
                                    style={{
                                      width: `${Math.min(
                                        100,
                                        Math.max(0, expScore * 100)
                                      )}%`,
                                    }}
                                  />
                                </div>
                              </div>

                              <div className="score-box">
                                <div className="score-box-top">
                                  <span>Verified Boost</span>
                                  <strong>+{boost.toFixed(2)}</strong>
                                </div>
                                <div className="score-bar-track">
                                  <div
                                    className="score-bar-fill"
                                    style={{
                                      width: boost > 0 ? "100%" : "0%",
                                    }}
                                  />
                                </div>
                              </div>
                            </div>

                            {candSkills.length > 0 && (
                              <div className="skill-list">
                                {candSkills.slice(0, 10).map((sk) => (
                                  <span
                                    className="skill-tag skill-tag-neutral"
                                    key={sk}
                                  >
                                    {sk}
                                  </span>
                                ))}
                              </div>
                            )}

                            <div
                              className="row-actions"
                              style={{
                                justifyContent: "flex-end",
                                marginTop: 14,
                              }}
                            >
                              <button
                                type="button"
                                className="dashboard-secondary btn-sm"
                                disabled={
                                  busyKey === `avail-${empId}` ||
                                  rec.availabilityStatus === "SHORTLISTED" ||
                                  rec.availabilityStatus === "ALLOCATED"
                                }
                                onClick={() =>
                                  handleAvailabilityChange(empId, "SHORTLISTED")
                                }
                              >
                                {rec.availabilityStatus === "SHORTLISTED"
                                  ? "Shortlisted"
                                  : "Shortlist"}
                              </button>
                              <button
                                type="button"
                                className="dashboard-action btn-sm"
                                disabled={
                                  busyKey === `avail-${empId}` ||
                                  rec.availabilityStatus === "ALLOCATED"
                                }
                                onClick={() =>
                                  handleAvailabilityChange(empId, "ALLOCATED")
                                }
                              >
                                <CheckCircle2 size={14} />
                                {rec.availabilityStatus === "ALLOCATED"
                                  ? "Allocated"
                                  : "Allocate"}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <div
                    className="panel-heading"
                    style={{ marginBottom: 14 }}
                  >
                    <p className="panel-subtitle">
                      Direct employee applications for {selectedJob.jobId}{" "}
                      (strictly separate from AI vector recommendations).
                    </p>
                    <button
                      type="button"
                      className="dashboard-secondary btn-sm"
                      onClick={() => loadApplicants(selectedJobId)}
                    >
                      <RefreshCw size={13} />
                      Refresh
                    </button>
                  </div>

                  {appsLoading && applicants.length === 0 ? (
                    <p className="muted-text">Loading applications...</p>
                  ) : applicants.length === 0 ? (
                    <div className="allocation-empty">
                      <Users size={34} />
                      <h3>No employee applications yet</h3>
                      <p>
                        Employees can browse published jobs and apply from their
                        workspace.
                      </p>
                    </div>
                  ) : (() => {
                    const pendingApps = applicants.filter((a) =>
                      ["SUBMITTED", "UNDER_REVIEW", "SHORTLISTED"].includes(
                        String(a.status || "SUBMITTED").toUpperCase()
                      )
                    );
                    const acceptedApps = applicants.filter(
                      (a) => String(a.status || "").toUpperCase() === "ACCEPTED"
                    );
                    const closedApps = applicants.filter((a) =>
                      ["REJECTED", "WITHDRAWN"].includes(
                        String(a.status || "").toUpperCase()
                      )
                    );

                    const renderApplicantCard = (appItem, showActions) => {
                      const empId = appItem.employeeProfileId || "—";
                      const st = String(
                        appItem.status || "SUBMITTED"
                      ).toUpperCase();
                      const isBusy = busyKey === `app-${appItem.id}`;
                      const appSkills = Array.isArray(appItem.skills)
                        ? appItem.skills
                        : [];

                      return (
                        <div
                          className="allocation-employee-card"
                          key={appItem.id}
                        >
                          <div className="allocation-employee-top">
                            <div>
                              <div className="row-actions">
                                <h3 style={{ margin: 0 }}>
                                  {appItem.fullName || empId}
                                </h3>
                                <span className="project-meta">({empId})</span>
                                <span
                                  className={`badge-pill ${getAppBadgeClass(
                                    st
                                  )}`}
                                >
                                  {st}
                                </span>
                                {appItem.isVerified && (
                                  <span className="badge-pill badge-green">
                                    Verified
                                  </span>
                                )}
                              </div>
                              <p
                                className="project-meta"
                                style={{ marginTop: 4 }}
                              >
                                {appItem.designation || "Consultant"} ·
                                Application {appItem.id}
                              </p>
                              {appItem.coverNote && (
                                <p style={{ margin: "8px 0 0" }}>
                                  {appItem.coverNote}
                                </p>
                              )}
                              {appSkills.length > 0 && (
                                <div className="skill-list">
                                  {appSkills.map((sk) => (
                                    <span
                                      className="skill-tag skill-tag-neutral"
                                      key={sk}
                                    >
                                      {sk}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            {showActions ? (
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="dashboard-secondary btn-sm"
                                  disabled={
                                    isBusy ||
                                    st === "UNDER_REVIEW" ||
                                    st === "SHORTLISTED"
                                  }
                                  onClick={() =>
                                    handleApplicationStatus(
                                      appItem,
                                      "UNDER_REVIEW"
                                    )
                                  }
                                >
                                  Review
                                </button>
                                <button
                                  type="button"
                                  className="dashboard-secondary btn-sm"
                                  disabled={isBusy || st === "SHORTLISTED"}
                                  onClick={() =>
                                    handleApplicationStatus(
                                      appItem,
                                      "SHORTLISTED"
                                    )
                                  }
                                >
                                  Shortlist
                                </button>
                                <button
                                  type="button"
                                  className="dashboard-action btn-sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleApplicationStatus(appItem, "ACCEPTED")
                                  }
                                >
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  className="dashboard-danger btn-sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleApplicationStatus(appItem, "REJECTED")
                                  }
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span
                                className={`badge-pill ${getAppBadgeClass(st)}`}
                              >
                                {st === "ACCEPTED"
                                  ? "Accepted & Allocated"
                                  : st}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    };

                    return (
                      <div style={{ display: "grid", gap: 20 }}>
                        <div>
                          <h4 style={{ margin: "0 0 10px", fontSize: 13.5 }}>
                            Pending Review ({pendingApps.length})
                          </h4>
                          {pendingApps.length === 0 ? (
                            <p className="muted-text" style={{ margin: 0 }}>
                              No pending applications remaining for this project.
                            </p>
                          ) : (
                            <div className="allocation-employee-list">
                              {pendingApps.map((appItem) =>
                                renderApplicantCard(appItem, true)
                              )}
                            </div>
                          )}
                        </div>

                        {acceptedApps.length > 0 && (
                          <div>
                            <h4 style={{ margin: "0 0 10px", fontSize: 13.5 }}>
                              Accepted for Project ({acceptedApps.length})
                            </h4>
                            <div className="allocation-employee-list">
                              {acceptedApps.map((appItem) =>
                                renderApplicantCard(appItem, false)
                              )}
                            </div>
                          </div>
                        )}

                        {closedApps.length > 0 && (
                          <div>
                            <h4 style={{ margin: "0 0 10px", fontSize: 13.5 }}>
                              Rejected / Withdrawn ({closedApps.length})
                            </h4>
                            <div className="allocation-employee-list">
                              {closedApps.map((appItem) =>
                                renderApplicantCard(appItem, false)
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* Manager AI RAG Assistant */}
            <div className="dashboard-panel" style={{ marginBottom: 0 }}>
              <div className="panel-heading">
                <div>
                  <h2>Manager AI RAG Assistant</h2>
                  <p className="panel-subtitle">
                    Grounded on {selectedJob.jobId} requirements and top-ranked
                    candidates via Document-AI (:8085).
                  </p>
                </div>
                {ragResponse?.providerMode && (
                  <span className="badge-pill badge-blue">
                    Provider: {ragResponse.providerMode}
                  </span>
                )}
              </div>

              <div className="ai-box">
                <div className="ai-presets">
                  {MANAGER_RAG_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className="dashboard-secondary btn-sm"
                      disabled={ragLoading}
                      onClick={() => runManagerRag(preset)}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <form
                  className="ai-question-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    runManagerRag(ragQuestion);
                  }}
                >
                  <input
                    type="text"
                    value={ragQuestion}
                    onChange={(e) => setRagQuestion(e.target.value)}
                    placeholder='Ask e.g. "compare top 3" or "who has verified Kafka experience?"'
                    required
                  />
                  <button
                    type="submit"
                    className="dashboard-action"
                    disabled={ragLoading}
                  >
                    <Sparkles size={15} />
                    {ragLoading ? "Querying RAG..." : "Ask Job RAG"}
                  </button>
                </form>

                {ragResponse && (
                  <div>
                    <div className="ai-answer">{ragResponse.answer}</div>

                    <div className="ai-meta-grid">
                      <div className="parsed-subcard">
                        <h4>Cited Candidate IDs</h4>
                        {ragResponse.citedEmployeeIds?.length ? (
                          <div className="skill-list">
                            {ragResponse.citedEmployeeIds.map((id) => (
                              <span className="badge-pill badge-green" key={id}>
                                {id}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="muted-text">None cited.</p>
                        )}
                      </div>

                      <div className="parsed-subcard">
                        <h4>Missing Skills Across Top Candidates</h4>
                        {ragResponse.missingSkillsAcrossTopCandidates?.length ? (
                          <div className="skill-list">
                            {ragResponse.missingSkillsAcrossTopCandidates.map(
                              (sk) => (
                                <span
                                  className="skill-tag skill-tag-warn"
                                  key={sk}
                                >
                                  {sk}
                                </span>
                              )
                            )}
                          </div>
                        ) : (
                          <p className="muted-text">None identified.</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
