import React, { useRef, useState } from "react";
import { CheckCircle2, FileText, ShieldCheck, Upload } from "lucide-react";

import { profileApi } from "../api/client";

export default function ResumeUpload({
  profile,
  onProfileUpdated,
  onEnsureProfile,
}) {
  const [mode, setMode] = useState("file");
  const [selectedFile, setSelectedFile] = useState(null);
  const [rawResumeText, setRawResumeText] = useState("");
  const [selfIntroClaim, setSelfIntroClaim] = useState(
    profile?.selfIntroClaim || ""
  );
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ text: "", type: "" });
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const f = e.target.files?.[0] || null;
    if (!f) return;
    if (!/\.(pdf|txt|md)$/i.test(f.name) || f.size === 0 || f.size > 10 * 1024 * 1024) {
      setStatus({
        text: "Please select a non-empty .pdf, .txt, or .md file up to 10 MB.",
        type: "error",
      });
      e.target.value = "";
      return;
    }
    setSelectedFile(f);
    setStatus({ text: `Selected ${f.name} (${Math.ceil(f.size / 1024)} KB).`, type: "" });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus({ text: "", type: "" });

    if (mode === "file" && !selectedFile) {
      setStatus({
        text: "Choose a .pdf, .txt, or .md resume file first, or switch to Paste Text.",
        type: "error",
      });
      return;
    }
    if (mode === "text" && rawResumeText.trim().length < 3) {
      setStatus({
        text: "Paste at least a few words of resume text before submitting.",
        type: "error",
      });
      return;
    }

    setBusy(true);
    try {
      if (!profile && onEnsureProfile) {
        await onEnsureProfile();
      }
      const updated =
        mode === "file"
          ? await profileApi.uploadResumeFile(selectedFile, selfIntroClaim)
          : await profileApi.uploadResumeText(rawResumeText.trim(), selfIntroClaim);

      onProfileUpdated(updated);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setStatus({
        text: "Resume parsed by Document-AI, verified against internal projects, and indexed into Vector DB (:8084).",
        type: "success",
      });
    } catch (err) {
      setStatus({ text: err.message || "Resume upload failed.", type: "error" });
    } finally {
      setBusy(false);
    }
  };

  const skills = Array.isArray(profile?.skills) ? profile.skills : [];
  const projects = Array.isArray(profile?.projects) ? profile.projects : [];
  const experience = Array.isArray(profile?.experience)
    ? profile.experience
    : [];
  const verifiedProjects = Array.isArray(profile?.verifiedProjectNames)
    ? profile.verifiedProjectNames
    : [];
  const processingStatus = profile?.processingStatus || "PENDING";

  return (
    <section className="resume-box">
      <div className="panel-heading">
        <div>
          <h3>Resume / CV Upload &amp; AI Parsing</h3>
          {/* <p className="panel-subtitle">
            Upload a <code>.pdf</code> / <code>.txt</code> / <code>.md</code> file or paste raw resume text.
            Document-AI (:8085) extracts skills, projects &amp; experience and indexes vectors (:8084).
          </p> */}
        </div>

        <div className="row-actions">
          <span
            className={`badge-pill ${
              profile?.isVerified ? "badge-green" : "badge-slate"
            }`}
          >
            <ShieldCheck size={13} />
            {profile?.isVerified ? "Verified Deloitte Experience" : "Unverified"}
          </span>
          <span
            className={`badge-pill ${
              processingStatus === "COMPLETED"
                ? "badge-green"
                : processingStatus === "FAILED"
                ? "badge-red"
                : "badge-amber"
            }`}
          >
            Vector: {processingStatus}
          </span>
        </div>
      </div>

      <div className="subtabs">
        <button
          type="button"
          className={`subtab ${mode === "file" ? "active" : ""}`}
          onClick={() => setMode("file")}
        >
          Upload File (.pdf / .txt)
        </button>
        <button
          type="button"
          className={`subtab ${mode === "text" ? "active" : ""}`}
          onClick={() => setMode("text")}
        >
          Paste Resume Text
        </button>
      </div>

      <form onSubmit={handleSubmit} className="profile-form">
        {mode === "file" ? (
          <div className="profile-form-full">
            <label htmlFor="resume-file-input">
              Resume File (.pdf, .txt, .md)
              <input
                ref={fileInputRef}
                id="resume-file-input"
                type="file"
                accept=".pdf,.txt,.md"
                onChange={handleFileChange}
              />
            </label>
            {/* <p className="muted-text" style={{ margin: "6px 0 0" }}>
              {selectedFile
                ? `Ready to upload: ${selectedFile.name} (${Math.ceil(
                    selectedFile.size / 1024
                  )} KB)`
                : profile?.resumeFileName
                ? `Last uploaded file: ${profile.resumeFileName}`
                : "No resume file chosen yet."}
            </p> */}
          </div>
        ) : (
          <label className="profile-form-full" htmlFor="resume-raw-text">
            Paste Resume Content
            <textarea
              id="resume-raw-text"
              rows={5}
              value={rawResumeText}
              onChange={(e) => setRawResumeText(e.target.value)}
              placeholder="Paste full resume text (skills, projects, work experience)..."
            />
          </label>
        )}

        <label className="profile-form-full" htmlFor="resume-claim-input">
          Optional Self-Intro / Internal Project Claim
          <input
            id="resume-claim-input"
            type="text"
            value={selfIntroClaim}
            onChange={(e) => setSelfIntroClaim(e.target.value)}
            placeholder="e.g., Built FinCore Payment Gateway settlement microservices with Spring Boot & Kafka"
          />
        </label>

        <div className="form-footer-actions">
          {/* <span className="muted-text">
            Internal Deloitte project claims are automatically verified against internal records.
          </span> */}
          <button
            type="submit"
            className="dashboard-action"
            disabled={busy}
          >
            <Upload size={15} />
            {busy ? "Parsing & Indexing..." : "Parse, Verify & Index"}
          </button>
        </div>
      </form>

      {status.text && (
        <div
          className={`inline-banner ${status.type === "error" ? "error" : ""}`}
          style={{ marginTop: 14, marginBottom: 0 }}
          role="status"
        >
          <span>{status.text}</span>
        </div>
      )}

      {(verifiedProjects.length > 0 ||
        skills.length > 0 ||
        projects.length > 0 ||
        experience.length > 0) && (
        <div className="parsed-section-grid">
          <div className="parsed-subcard">
            <h4>Parsed &amp; Indexed Skills ({skills.length})</h4>
            {skills.length > 0 ? (
              <div className="skill-list">
                {skills.map((skill) => (
                  <span className="skill-tag" key={skill}>
                    {skill}
                  </span>
                ))}
              </div>
            ) : (
              <p className="muted-text">No skills parsed yet.</p>
            )}

            {verifiedProjects.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <h4>Verified Internal Projects</h4>
                <div className="skill-list">
                  {verifiedProjects.map((name) => (
                    <span className="badge-pill badge-green" key={name}>
                      <CheckCircle2 size={12} />
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="parsed-subcard">
            <h4>
              <FileText size={14} style={{ verticalAlign: "text-bottom", marginRight: 6 }} />
              Parsed Projects ({projects.length}) &amp; Experience ({experience.length})
            </h4>
            {projects.map((pr, idx) => (
              <div className="parsed-item" key={`${pr.name}-${idx}`}>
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
                {Array.isArray(pr.technologies) && pr.technologies.length > 0 && (
                  <small className="muted-text">
                    Tech: {pr.technologies.join(", ")}
                  </small>
                )}
              </div>
            ))}
            {experience.map((ex, idx) => (
              <div className="parsed-item" key={`${ex.role}-${idx}`}>
                <strong>
                  {ex.role} · {ex.company} ({ex.duration})
                </strong>
                {Array.isArray(ex.highlights) && ex.highlights.length > 0 && (
                  <p className="muted-text" style={{ margin: "4px 0 0" }}>
                    {ex.highlights.join(" • ")}
                  </p>
                )}
              </div>
            ))}
            {projects.length === 0 && experience.length === 0 && (
              <p className="muted-text">
                Upload or paste a resume to see structured projects and experience.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
