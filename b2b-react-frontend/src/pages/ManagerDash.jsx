import React, { useCallback, useEffect, useState } from "react";
import {
  BriefcaseBusiness,
  ChartNoAxesCombined,
  Clock,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";

import { jobApi, profileApi } from "../api/client";
import Navbar from "../components/Navbar";
import Sidebar from "../components/Sidebar";
import StatCard from "../components/Statcard";
import AllocationDemo from "./AllocationDemo";

import "../style/Dash.css";

const BLANK_JOB_FORM = {
  title: "",
  department: "Technology Consulting",
  durationMonths: "6",
  openPositions: "1",
  requiredSkills: "",
  description: "",
  requirementsText: "",
};

const AVAILABILITY_OPTIONS = [
  "BENCH",
  "SHORTLISTED",
  "ALLOCATED",
  "UNAVAILABLE",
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

function getJobBadgeClass(status) {
  const s = String(status || "DRAFT").toUpperCase();
  if (s === "PUBLISHED") return "badge-green";
  if (s === "CLOSED") return "badge-slate";
  return "badge-amber";
}

export default function ManagerDashboard() {
  const [page, setPage] = useState("Dashboard");
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState("");
  const [banner, setBanner] = useState({ text: "", type: "" });

  // Create job form
  const [jobForm, setJobForm] = useState(BLANK_JOB_FORM);
  const [creatingJob, setCreatingJob] = useState(false);
  const [busyJobId, setBusyJobId] = useState("");

  // Employee directory filters & modal
  const [empSearch, setEmpSearch] = useState("");
  const [availFilter, setAvailFilter] = useState("ALL");
  const [verifiedOnlyFilter, setVerifiedOnlyFilter] = useState(false);
  const [busyEmpId, setBusyEmpId] = useState("");
  const [detailEmployee, setDetailEmployee] = useState(null);

  const loadEmployees = useCallback(async () => {
    const list = await profileApi.listEmployees();
    setEmployees(Array.isArray(list) ? list : []);
  }, []);

  const loadJobs = useCallback(async () => {
    const res = await jobApi.listJobs();
    const list = unwrapList(res, "jobs", "items", "data");
    setJobs(list);
    setSelectedJobId((prev) => {
      if (prev && list.some((j) => j.jobId === prev)) return prev;
      return list[0]?.jobId || "";
    });
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setBanner({ text: "", type: "" });
    const [empRes, jobsRes] = await Promise.allSettled([
      loadEmployees(),
      loadJobs(),
    ]);
    if (empRes.status === "rejected") {
      setBanner({
        text: `Failed to load employees: ${empRes.reason?.message || "Error"}`,
        type: "error",
      });
    } else if (jobsRes.status === "rejected") {
      setBanner({
        text: `Failed to load jobs: ${jobsRes.reason?.message || "Error"}`,
        type: "error",
      });
    }
    setLoading(false);
  }, [loadEmployees, loadJobs]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleCreateJob = async (publishImmediately) => {
    setBanner({ text: "", type: "" });
    if (!jobForm.title.trim() || !jobForm.requirementsText.trim()) {
      setBanner({
        text: "Enter a job title and requirements text (minimum 5 characters).",
        type: "error",
      });
      return;
    }

    setCreatingJob(true);
    try {
      const created = await jobApi.createJob({
        title: jobForm.title.trim(),
        department: jobForm.department.trim() || "Technology Consulting",
        durationMonths: Math.max(1, Number(jobForm.durationMonths) || 6),
        openPositions: Math.max(1, Number(jobForm.openPositions) || 1),
        description:
          jobForm.description.trim() || jobForm.requirementsText.trim(),
        requirementsText: jobForm.requirementsText.trim(),
        requiredSkills: jobForm.requiredSkills
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      });

      if (publishImmediately && created?.jobId) {
        await jobApi.publishJob(created.jobId);
        setBanner({
          text: `Job ${created.jobId} created & published to Vector DB (:8084).`,
          type: "success",
        });
      } else {
        setBanner({
          text: `Draft job ${created?.jobId || ""} created.`,
          type: "success",
        });
      }
      setJobForm(BLANK_JOB_FORM);
      await loadJobs();
      if (created?.jobId) setSelectedJobId(created.jobId);
    } catch (err) {
      setBanner({ text: err.message, type: "error" });
    } finally {
      setCreatingJob(false);
    }
  };

  const handleJobAction = async (jobId, action) => {
    setBusyJobId(jobId);
    setBanner({ text: "", type: "" });
    try {
      if (action === "publish") {
        await jobApi.publishJob(jobId);
        setBanner({
          text: `Job ${jobId} published & indexed into Vector DB (:8084).`,
          type: "success",
        });
      } else {
        await jobApi.closeJob(jobId);
        setBanner({ text: `Job ${jobId} closed.`, type: "success" });
      }
      await loadJobs();
    } catch (err) {
      setBanner({ text: err.message, type: "error" });
    } finally {
      setBusyJobId("");
    }
  };

  const handleAvailabilityChange = async (employeeId, nextStatus) => {
    setBusyEmpId(employeeId);
    setBanner({ text: "", type: "" });
    try {
      await profileApi.updateAvailability(employeeId, nextStatus);
      await loadEmployees();
      setBanner({
        text: `Updated ${employeeId} availability to ${nextStatus}.`,
        type: "success",
      });
    } catch (err) {
      setBanner({ text: err.message, type: "error" });
    } finally {
      setBusyEmpId("");
    }
  };

  const totalCount = employees.length;
  const benchCount = employees.filter(
    (e) => e.availabilityStatus === "BENCH"
  ).length;
  const shortlistedCount = employees.filter(
    (e) => e.availabilityStatus === "SHORTLISTED"
  ).length;
  const allocatedCount = employees.filter(
    (e) => e.availabilityStatus === "ALLOCATED"
  ).length;
  const unavailableCount = employees.filter(
    (e) => e.availabilityStatus === "UNAVAILABLE"
  ).length;
  const publishedJobsCount = jobs.filter(
    (j) => j.status === "PUBLISHED"
  ).length;
  const billableRate =
    totalCount > 0 ? Math.round((100 * allocatedCount) / totalCount) : 0;

  const filteredEmployees = employees.filter((e) => {
    if (availFilter !== "ALL" && e.availabilityStatus !== availFilter) {
      return false;
    }
    if (verifiedOnlyFilter && !e.isVerified) {
      return false;
    }
    const q = empSearch.trim().toLowerCase();
    if (!q) return true;
    return [
      e.fullName,
      e.employeeId,
      e.designation,
      e.location,
      Array.isArray(e.skills) ? e.skills.join(", ") : "",
    ]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  });

  const renderDirectory = () => (
    <div className="dashboard-panel">
      <div className="panel-heading">
        <div>
          <h2>Bench Talent Directory ({filteredEmployees.length})</h2>
          <p className="panel-subtitle">
            Live employee profiles from Profile Service (:8082). Filter by
            skills, verification, or update availability status.
          </p>
        </div>
        <button
          type="button"
          className="dashboard-secondary btn-sm"
          onClick={loadEmployees}
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      <div className="filter-toolbar">
        <div className="dashboard-search">
          <Search size={16} />
          <input
            type="text"
            value={empSearch}
            onChange={(e) => setEmpSearch(e.target.value)}
            placeholder="Search name, ID, skill, or designation..."
          />
        </div>

        <div className="filter-controls">
          <select
            aria-label="Filter by availability"
            value={availFilter}
            onChange={(e) => setAvailFilter(e.target.value)}
          >
            <option value="ALL">All Statuses</option>
            {AVAILABILITY_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={verifiedOnlyFilter}
              onChange={(e) => setVerifiedOnlyFilter(e.target.checked)}
            />
            Verified Only
          </label>
        </div>
      </div>

      <div className="table-wrapper">
        <table className="dashboard-table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Skills</th>
              <th>Verification &amp; Vector</th>
              <th>Availability</th>
              <th>Profile</th>
            </tr>
          </thead>
          <tbody>
            {filteredEmployees.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted-text">
                  No employees match your filters.
                </td>
              </tr>
            ) : (
              filteredEmployees.map((emp) => (
                <tr key={emp.employeeId}>
                  <td>
                    <strong>{emp.fullName}</strong>
                    <br />
                    <small>
                      {emp.employeeId} · {emp.designation} · {emp.location}
                    </small>
                  </td>
                  <td>
                    <div className="skill-list" style={{ margin: 0 }}>
                      {(emp.skills || []).slice(0, 6).map((sk) => (
                        <span
                          className="skill-tag skill-tag-neutral"
                          key={sk}
                        >
                          {sk}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <div className="row-actions">
                      <span
                        className={`badge-pill ${
                          emp.isVerified ? "badge-green" : "badge-slate"
                        }`}
                      >
                        {emp.isVerified ? "Verified" : "Unverified"}
                      </span>
                      <span
                        className={`badge-pill ${
                          emp.processingStatus === "COMPLETED"
                            ? "badge-blue"
                            : "badge-amber"
                        }`}
                      >
                        {emp.processingStatus || "PENDING"}
                      </span>
                    </div>
                    {emp.verifiedProjectNames?.length > 0 && (
                      <small style={{ display: "block", marginTop: 4 }}>
                        {emp.verifiedProjectNames.join(", ")}
                      </small>
                    )}
                  </td>
                  <td>
                    <select
                      aria-label={`Availability for ${emp.fullName}`}
                      value={emp.availabilityStatus}
                      disabled={busyEmpId === emp.employeeId}
                      onChange={(e) =>
                        handleAvailabilityChange(emp.employeeId, e.target.value)
                      }
                      style={{ minWidth: 145 }}
                    >
                      {AVAILABILITY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="dashboard-text-link"
                      onClick={() => setDetailEmployee(emp)}
                    >
                      View Details
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderProjects = () => (
    <>
      <div className="dashboard-panel">
        <div className="panel-heading">
          <div>
            <h2>Create Project Requisition</h2>
            <p className="panel-subtitle">
              Document-AI (:8085) automatically parses structured requirements;
              publishing indexes vectors in Vector Service (:8084).
            </p>
          </div>
        </div>

        <form
          className="profile-form"
          onSubmit={(e) => {
            e.preventDefault();
            handleCreateJob(true);
          }}
        >
          <label htmlFor="mgr-job-title">
            Job Title
            <input
              id="mgr-job-title"
              type="text"
              value={jobForm.title}
              onChange={(e) =>
                setJobForm({ ...jobForm, title: e.target.value })
              }
              placeholder="e.g., Senior Cloud & GenAI Architect"
              required
            />
          </label>

          <label htmlFor="mgr-job-dept">
            Department
            <input
              id="mgr-job-dept"
              type="text"
              value={jobForm.department}
              onChange={(e) =>
                setJobForm({ ...jobForm, department: e.target.value })
              }
              required
            />
          </label>

          <label htmlFor="mgr-job-duration">
            Duration (months)
            <input
              id="mgr-job-duration"
              type="number"
              min={1}
              max={120}
              value={jobForm.durationMonths}
              onChange={(e) =>
                setJobForm({ ...jobForm, durationMonths: e.target.value })
              }
              required
            />
          </label>

          <label htmlFor="mgr-job-positions">
            Open Positions
            <input
              id="mgr-job-positions"
              type="number"
              min={1}
              max={500}
              value={jobForm.openPositions}
              onChange={(e) =>
                setJobForm({ ...jobForm, openPositions: e.target.value })
              }
              required
            />
          </label>

          <label className="profile-form-full" htmlFor="mgr-job-skills">
            Required Skills (optional comma-separated — merged with AI parsing)
            <input
              id="mgr-job-skills"
              type="text"
              value={jobForm.requiredSkills}
              onChange={(e) =>
                setJobForm({ ...jobForm, requiredSkills: e.target.value })
              }
              placeholder="Java, Spring Boot, Kafka, Kubernetes, Docker"
            />
          </label>

          <label className="profile-form-full" htmlFor="mgr-job-desc">
            Description
            <textarea
              id="mgr-job-desc"
              value={jobForm.description}
              onChange={(e) =>
                setJobForm({ ...jobForm, description: e.target.value })
              }
              placeholder="Role summary, client context, and deliverables..."
            />
          </label>

          <label className="profile-form-full" htmlFor="mgr-job-req">
            Requirements Text
            <textarea
              id="mgr-job-req"
              value={jobForm.requirementsText}
              onChange={(e) =>
                setJobForm({ ...jobForm, requirementsText: e.target.value })
              }
              placeholder="4+ years Java, Spring Boot microservices, Kafka event streaming, Docker..."
              required
            />
          </label>

          <div className="form-footer-actions">
            <span className="muted-text">
              Save as Draft to review first, or Create &amp; Publish immediately.
            </span>
            <div className="row-actions">
              <button
                type="button"
                className="dashboard-secondary"
                disabled={creatingJob}
                onClick={() => handleCreateJob(false)}
              >
                Save Draft
              </button>
              <button
                type="submit"
                className="dashboard-action"
                disabled={creatingJob}
              >
                {creatingJob ? "Creating..." : "+ Create & Publish"}
              </button>
            </div>
          </div>
        </form>
      </div>

      <div className="dashboard-panel">
        <div className="panel-heading">
          <div>
            <h2>All Project Requisitions ({jobs.length})</h2>
            <p className="panel-subtitle">
              Publish drafts, close filled roles, or jump straight to AI
              matching &amp; applicant review.
            </p>
          </div>
        </div>

        <div className="project-list">
          {jobs.map((job) => {
            const reqSkills =
              job.structuredRequirements?.requiredSkills ||
              job.requiredSkills ||
              [];
            return (
              <div className="project-card" key={job.jobId}>
                <div>
                  <div className="project-header">
                    <div>
                      <h3>{job.title}</h3>
                      <div className="project-meta">
                        {job.jobId} · {job.department} · {job.durationMonths} mo
                        · {job.openPositions} pos
                      </div>
                    </div>
                    <span
                      className={`badge-pill ${getJobBadgeClass(job.status)}`}
                    >
                      {job.status}
                    </span>
                  </div>

                  <p style={{ marginTop: 10 }}>
                    {job.description || job.requirementsText}
                  </p>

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

                <div className="quick-actions">
                  <button
                    type="button"
                    className="dashboard-action btn-sm"
                    onClick={() => {
                      setSelectedJobId(job.jobId);
                      setPage("Allocation");
                    }}
                  >
                    AI Match &amp; Applicants
                  </button>

                  {job.status === "DRAFT" && (
                    <button
                      type="button"
                      className="dashboard-secondary btn-sm"
                      disabled={busyJobId === job.jobId}
                      onClick={() => handleJobAction(job.jobId, "publish")}
                    >
                      Publish
                    </button>
                  )}

                  {job.status === "PUBLISHED" && (
                    <button
                      type="button"
                      className="dashboard-danger btn-sm"
                      disabled={busyJobId === job.jobId}
                      onClick={() => handleJobAction(job.jobId, "close")}
                    >
                      Close
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );

  let content;
  if (loading) {
    content = (
      <div className="dashboard-panel">
        <p className="muted-text">Loading live Manager Workspace...</p>
      </div>
    );
  } else {
    switch (page) {
      case "Projects":
        content = renderProjects();
        break;

      case "Allocation":
        content = (
          <AllocationDemo
            jobs={jobs}
            selectedJobId={selectedJobId}
            onSelectJob={setSelectedJobId}
            onRefreshJobs={loadJobs}
            onEmployeeUpdated={loadEmployees}
          />
        );
        break;

      case "Employees":
        content = renderDirectory();
        break;

      default:
        content = (
          <>
            <div className="dashboard-welcome">
              <div>
                <h1>Manager Operations Overview</h1>
                <p>
                  Live workforce bench distribution, published project
                  requisitions, and AI-powered staffing intelligence.
                </p>
              </div>
              <button
                type="button"
                className="dashboard-secondary btn-sm"
                onClick={loadWorkspace}
              >
                <RefreshCw size={14} />
                Refresh Data
              </button>
            </div>

            <div className="stats-grid">
              <StatCard
                title="Total Employees"
                value={totalCount}
                icon={Users}
                description="Active records in Profile Service (:8082)"
              />
              <StatCard
                title="On Bench"
                value={benchCount}
                icon={Clock}
                description="Eligible for AI candidate matching"
              />
              <StatCard
                title="Allocated"
                value={allocatedCount}
                icon={BriefcaseBusiness}
                description={`${shortlistedCount} shortlisted · ${billableRate}% billable rate`}
              />
              <StatCard
                title="Published Jobs"
                value={publishedJobsCount}
                icon={ChartNoAxesCombined}
                description={`${jobs.length} total requisitions in Job Service`}
              />
            </div>

            <div className="dashboard-panel">
              <h2>Workforce Distribution</h2>
              <div className="utilization-layout">
                <div
                  className="utilization-chart"
                  style={{
                    background: `conic-gradient(#86BC25 0% ${billableRate}%, #E5E7EB ${billableRate}% 100%)`,
                  }}
                >
                  <div className="chart-center">
                    <h2>{billableRate}%</h2>
                    <span>Allocated</span>
                  </div>
                </div>

                <div className="chart-legend">
                  <p>
                    <span
                      className="legend-dot"
                      style={{ background: "#86BC25" }}
                    />
                    Allocated / Billable: <strong>{allocatedCount}</strong>
                  </p>
                  <p>
                    <span
                      className="legend-dot"
                      style={{ background: "#F59E0B" }}
                    />
                    Shortlisted: <strong>{shortlistedCount}</strong>
                  </p>
                  <p>
                    <span
                      className="legend-dot"
                      style={{ background: "#3B82F6" }}
                    />
                    On Bench: <strong>{benchCount}</strong>
                  </p>
                  <p>
                    <span
                      className="legend-dot"
                      style={{ background: "#94A3B8" }}
                    />
                    Unavailable: <strong>{unavailableCount}</strong>
                  </p>
                </div>
              </div>
            </div>

            <div className="quick-action-grid">
              <div className="quick-action-card">
                <div>
                  <div className="quick-action-icon">
                    <BriefcaseBusiness size={26} />
                  </div>
                  <h2 style={{ marginTop: 12 }}>Manage Requisitions</h2>
                  <p>
                    Create draft jobs, parse job requirements with Document-AI,
                    and publish to Vector DB.
                  </p>
                </div>
                <button
                  type="button"
                  className="dashboard-action"
                  onClick={() => setPage("Projects")}
                >
                  + Create / View Jobs
                </button>
              </div>

              <div className="quick-action-card">
                <div>
                  <div className="quick-action-icon">
                    <Users size={26} />
                  </div>
                  <h2 style={{ marginTop: 12 }}>AI Match &amp; Job RAG</h2>
                  <p>
                    Run 50/35/15 vector recommendations, review employee
                    applications separately, and query RAG.
                  </p>
                </div>
                <button
                  type="button"
                  className="dashboard-action"
                  onClick={() => setPage("Allocation")}
                >
                  Open Allocation Workspace
                </button>
              </div>

              <div className="quick-action-card">
                <div>
                  <div className="quick-action-icon">
                    <ShieldCheck size={26} />
                  </div>
                  <h2 style={{ marginTop: 12 }}>Bench Talent Directory</h2>
                  <p>
                    Inspect verified Deloitte projects, skills, and update
                    employee availability statuses.
                  </p>
                </div>
                <button
                  type="button"
                  className="dashboard-action"
                  onClick={() => setPage("Employees")}
                >
                  Browse Bench Talent
                </button>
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

      {detailEmployee && (
        <div
          className="detail-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setDetailEmployee(null)}
        >
          <div className="detail-modal" onClick={(e) => e.stopPropagation()}>
            <div className="panel-heading">
              <div>
                <h2 style={{ margin: 0 }}>{detailEmployee.fullName}</h2>
                <p className="panel-subtitle">
                  {detailEmployee.employeeId} · {detailEmployee.designation} ·{" "}
                  {detailEmployee.location}
                </p>
              </div>
              <button
                type="button"
                className="dashboard-secondary btn-sm"
                onClick={() => setDetailEmployee(null)}
              >
                <X size={14} />
                Close
              </button>
            </div>

            <div className="row-actions" style={{ marginBottom: 14 }}>
              <span
                className={`badge-pill ${getAvailabilityBadgeClass(
                  detailEmployee.availabilityStatus
                )}`}
              >
                {detailEmployee.availabilityStatus}
              </span>
              <span
                className={`badge-pill ${
                  detailEmployee.isVerified ? "badge-green" : "badge-slate"
                }`}
              >
                {detailEmployee.isVerified
                  ? "Verified Deloitte Experience"
                  : "Unverified"}
              </span>
              {detailEmployee.resumeFileName && (
                <span className="badge-pill badge-slate">
                  Resume: {detailEmployee.resumeFileName}
                </span>
              )}
            </div>

            {detailEmployee.selfIntroClaim && (
              <p>{detailEmployee.selfIntroClaim}</p>
            )}

            <div className="parsed-subcard" style={{ marginBottom: 12 }}>
              <h4>Skills</h4>
              <div className="skill-list">
                {(detailEmployee.skills || []).map((sk) => (
                  <span className="skill-tag" key={sk}>
                    {sk}
                  </span>
                ))}
              </div>
            </div>

            <div className="parsed-subcard" style={{ marginBottom: 12 }}>
              <h4>Projects ({detailEmployee.projects?.length || 0})</h4>
              {(detailEmployee.projects || []).map((pr, idx) => (
                <div className="parsed-item" key={idx}>
                  <div className="row-actions">
                    <strong>{pr.name}</strong>
                    {pr.isInternal && (
                      <span className="badge-pill badge-green">Internal</span>
                    )}
                  </div>
                  {pr.description && (
                    <p className="muted-text" style={{ margin: "4px 0" }}>
                      {pr.description}
                    </p>
                  )}
                </div>
              ))}
              {!detailEmployee.projects?.length && (
                <p className="muted-text">No projects listed.</p>
              )}
            </div>

            <div className="parsed-subcard">
              <h4>Experience ({detailEmployee.experience?.length || 0})</h4>
              {(detailEmployee.experience || []).map((ex, idx) => (
                <div className="parsed-item" key={idx}>
                  <strong>
                    {ex.role} · {ex.company} ({ex.duration})
                  </strong>
                  {ex.highlights?.length > 0 && (
                    <p className="muted-text" style={{ margin: "4px 0 0" }}>
                      {ex.highlights.join(" • ")}
                    </p>
                  )}
                </div>
              ))}
              {!detailEmployee.experience?.length && (
                <p className="muted-text">No experience listed.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
