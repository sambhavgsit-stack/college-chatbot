import { useState } from "react";
import { api } from "./api";
import { shrinkImage } from "./image";
import { Upload, CircleHelp, Library, ChartColumn, Search, UserRound, CircleCheck, CloudUpload, FileText, Download, Inbox, Hourglass, Trash2, X } from "lucide-react";

function QuickFAQ({ question, token, onAdded }) {
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function submitAnswer() {
    if (!answer.trim()) return;
    setLoading(true);
    setError("");
    try {
      await api("/faq", { token, json: { question, answer } });
      setDone(true);
      setOpen(false);
      onAdded();
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  }

  if (done) return <div style={{ fontSize: "12px", color: "#6ee7b7", marginTop: "6px" }}><CircleCheck size={13} /> Added to FAQ</div>;

  return (
    <div>
      {!open ? (
        <button className="quick-faq-btn" onClick={() => setOpen(true)}>+ Add Answer to FAQ</button>
      ) : (
        <div className="quick-faq-area">
          <textarea
            placeholder="Type the answer here..."
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            rows={2}
            className="admin-input"
            style={{ marginBottom: "8px" }}
          />
          {error && <div className="error-box">{error}</div>}
          <div style={{ display: "flex", gap: "8px" }}>
            <button className="btn-primary" style={{ padding: "8px 16px", fontSize: "13px" }} onClick={submitAnswer} disabled={loading}>
              {loading ? "Saving..." : "Save to FAQ"}
            </button>
            <button className="btn-secondary" style={{ padding: "8px 14px" }} onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

const TABS = [
  ["upload", "Upload", Upload], ["faq", "FAQ", CircleHelp], ["knowledge", "Knowledge", Library],
  ["analytics", "Analytics", ChartColumn], ["test", "Test RAG", Search], ["account", "Account", UserRound],
];

function RetrievalTester({ token }) {
  const [query, setQuery] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function run() {
    if (!query.trim()) return;
    setLoading(true);
    setError("");
    try {
      setData(await api("/retrieve", { token, json: { query } }));
    } catch (err) {
      setError(err.message);
      setData(null);
    }
    setLoading(false);
  }

  return (
    <div className="admin-card">
      <h3>Test retrieval</h3>
      <p className="subtitle">See which passages the system finds for a question, before the AI writes an answer</p>
      <input className="admin-input" placeholder="e.g. hostel fee kitni hai" value={query}
        onChange={e => setQuery(e.target.value)} onKeyDown={e => e.key === "Enter" && run()} />
      <button className="btn-primary" onClick={run} disabled={loading}>{loading ? "Searching..." : "Search"}</button>
      {error && <div className="error-box" style={{ marginTop: "12px" }}>{error}</div>}
      {data && (
        <>
          <p className="section-hint" style={{ marginTop: "16px" }}>
            {data.mode === "hybrid" ? "Hybrid search (meaning + keywords)" : "Keyword search only"}
            {data.vectorDb && ` · vectors: ${data.vectorDb === "atlas" ? "Atlas Vector Search" : "in memory"}`} · {data.results.length} passage(s) · {data.tookMs} ms
          </p>
          {data.results.map((r, i) => (
            <div key={i} className="question-item">
              <div className="question-text">[{i + 1}] {r.name}{r.page ? ` · page ${r.page}` : ""}</div>
              <div className="question-meta">
                fused {r.fused.toFixed(4)} · BM25 {r.keyword.toFixed(2)} · similarity {r.similarity == null ? "n/a" : r.similarity.toFixed(3)}
              </div>
              <p className="passage-text">{r.text}</p>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function Account({ token, user, notify, onToken }) {
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "" });
  const [faculty, setFaculty] = useState({ name: "", email: "", password: "" });

  async function submit(path, json, reset) {
    try {
      const data = await api(path, { token, json });
      if (data.token) onToken(data.token);
      notify(data.message);
      reset();
    } catch (err) {
      notify(err.message, true);
    }
  }

  const field = (state, set, key, label, type = "text") => (
    <input className="admin-input" type={type} placeholder={label} aria-label={label} value={state[key]}
      onChange={e => set({ ...state, [key]: e.target.value })} />
  );

  return (
    <div className="admin-card">
      <h3>Change password</h3>
      <p className="subtitle">At least 8 characters</p>
      {field(passwords, setPasswords, "currentPassword", "Current password", "password")}
      {field(passwords, setPasswords, "newPassword", "New password", "password")}
      <button className="btn-primary" onClick={() => submit("/change-password", passwords, () => setPasswords({ currentPassword: "", newPassword: "" }))}>
        Change password
      </button>
      {user?.role === "admin" && (
        <>
          <h3 style={{ marginTop: "28px" }}>Add faculty account</h3>
          <p className="subtitle">Faculty can upload content and view analytics</p>
          {field(faculty, setFaculty, "name", "Name")}
          {field(faculty, setFaculty, "email", "Email", "email")}
          {field(faculty, setFaculty, "password", "Temporary password", "password")}
          <button className="btn-primary" onClick={() => submit("/users", faculty, () => setFaculty({ name: "", email: "", password: "" }))}>
            Create account
          </button>
        </>
      )}
    </div>
  );
}

function AdminPanel({ token, user, onToken }) {
  const [activeTab, setActiveTab] = useState("upload");
  const [file, setFile] = useState(null);
  const [downloadable, setDownloadable] = useState(false);
  const [faqQuestion, setFaqQuestion] = useState("");
  const [faqAnswer, setFaqAnswer] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [knowledge, setKnowledge] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(false);

  function notify(text, error = false) {
    setMessage(text);
    setIsError(error);
  }

  async function uploadFile() {
    if (!file) return notify("Please select a file first.", true);
    setLoading(true);
    notify("");
    const formData = new FormData();
    formData.append("file", await shrinkImage(file, 3000));
    formData.append("downloadable", downloadable);
    try {
      notify((await api("/upload", { token, body: formData })).message);
      setFile(null);
      setDownloadable(false);
    } catch (err) {
      notify(err.message, true);
    }
    setLoading(false);
  }

  async function addFaq() {
    if (!faqQuestion.trim() || !faqAnswer.trim()) return notify("Fill both question and answer.", true);
    setLoading(true);
    try {
      notify((await api("/faq", { token, json: { question: faqQuestion, answer: faqAnswer } })).message);
      setFaqQuestion("");
      setFaqAnswer("");
    } catch (err) {
      notify(err.message, true);
    }
    setLoading(false);
  }

  async function loadKnowledge() {
    try {
      setKnowledge((await api("/knowledge", { token })).items);
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function deleteItem(item) {
    if (!window.confirm(`Delete "${item.name}"? Students will no longer get answers from it.`)) return;
    try {
      notify((await api(`/knowledge/${item.id}`, { token, method: "DELETE" })).message);
      loadKnowledge();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function loadAnalytics() {
    setLoading(true);
    try {
      setAnalytics(await api("/analytics", { token }));
    } catch (err) {
      notify(err.message, true);
    }
    setLoading(false);
  }

  function openTab(tab) {
    setActiveTab(tab);
    notify("");
    if (tab === "knowledge") loadKnowledge();
    if (tab === "analytics") loadAnalytics();
  }

  function dropFile(e) {
    e.preventDefault();
    if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
  }

  const questionList = (items, countKey) => items.map(item => (
    <div key={item.question} className="question-item">
      <div className="question-top">
        <div>
          <div className="question-text">{item.question}</div>
          <div className="question-meta">Last asked: {new Date(item.lastAsked).toLocaleString()}</div>
        </div>
        <span className={"count-badge " + (item[countKey] >= 5 ? "count-high" : item[countKey] >= 3 ? "count-mid" : "count-low")}>
          {item[countKey]}×
        </span>
      </div>
      <QuickFAQ question={item.question} token={token} onAdded={() => notify("FAQ added successfully!")} />
    </div>
  ));

  return (
    <div className="admin-container">
      <div className="admin-header">
        <h2>Admin panel</h2>
        <p>Manage college knowledge base and monitor student activity</p>
      </div>

      <div className="admin-tabs">
        {TABS.map(([id, label, Icon]) => (
          <button key={id} className={"admin-tab" + (activeTab === id ? " active" : "")} onClick={() => openTab(id)}><Icon size={15} strokeWidth={1.6} /> {label}</button>
        ))}
      </div>

      {message && (
        <div className={isError ? "error-box" : "success-banner"} role="status">
          <span style={{ flex: 1 }}>{message}</span>
          <button onClick={() => notify("")} aria-label="Dismiss" style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", fontSize: "16px" }}><X size={16} /></button>
        </div>
      )}

      {activeTab === "test" && <RetrievalTester token={token} />}
      {activeTab === "account" && <Account token={token} user={user} notify={notify} onToken={onToken} />}

      {activeTab === "upload" && (
        <div className="admin-card">
          <h3>Upload a document</h3>
          <p className="subtitle">Scanned PDFs and photos of notices are read with OCR (English and Hindi)</p>

          <div
            className="file-upload-area"
            onClick={() => document.getElementById('fileInput').click()}
            onDragOver={e => e.preventDefault()}
            onDrop={dropFile}
          >
            <span className="upload-icon"><CloudUpload size={34} strokeWidth={1.3} /></span>
            <p>{file ? file.name : "Click or drop a file here"}</p>
            <p style={{ fontSize: "11px", marginTop: "4px", color: "var(--text-dim)" }}>
              PDF, DOCX, TXT, PNG, JPG, WEBP · up to 10 MB
            </p>
          </div>

          <input
            id="fileInput"
            type="file"
            accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp"
            onChange={(e) => { setFile(e.target.files[0] || null); e.target.value = ""; }}
            style={{ display: "none" }}
          />

          <label className="checkbox-label">
            <input type="checkbox" checked={downloadable} onChange={(e) => setDownloadable(e.target.checked)} />
            Allow students to download this file
          </label>

          <button className="btn-primary" onClick={uploadFile} disabled={loading}>
            {loading ? "Reading and indexing..." : "Upload Document"}
          </button>
        </div>
      )}

      {activeTab === "faq" && (
        <div className="admin-card">
          <h3>Add an FAQ</h3>
          <p className="subtitle">Add frequently asked questions for instant student answers</p>
          <input
            type="text"
            className="admin-input"
            placeholder="Question (e.g. When are the exams?)"
            value={faqQuestion}
            onChange={(e) => setFaqQuestion(e.target.value)}
          />
          <textarea
            className="admin-input"
            placeholder="Answer (e.g. Final exams start from 15th June 2025)"
            value={faqAnswer}
            onChange={(e) => setFaqAnswer(e.target.value)}
            rows={4}
            style={{ resize: "vertical" }}
          />
          <button className="btn-primary" onClick={addFaq} disabled={loading}>
            {loading ? "Adding..." : "Add FAQ"}
          </button>
        </div>
      )}

      {activeTab === "knowledge" && (
        <div className="admin-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
            <div>
              <h3>Knowledge base</h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "13px", marginTop: "2px" }}>{knowledge.length} items</p>
            </div>
            <button className="btn-secondary" onClick={loadKnowledge}>Refresh</button>
          </div>

          {knowledge.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon"><Inbox size={34} strokeWidth={1.3} /></span>
              <p>Nothing uploaded yet. Add documents or FAQs to get started.</p>
            </div>
          ) : (
            knowledge.map(item => (
              <div key={item.id} className="knowledge-item">
                <div className="knowledge-item-left">
                  <div className="knowledge-icon">{item.type === "faq" ? <CircleHelp size={17} strokeWidth={1.6} /> : <FileText size={17} strokeWidth={1.6} />}</div>
                  <div>
                    <div className="knowledge-name">{item.name}</div>
                    <div className="knowledge-meta">
                      by {item.uploadedBy} · {new Date(item.uploadedAt).toLocaleDateString()} · {item.chunkCount} passage(s)
                      {item.ocrPages ? " · OCR" : ""}{item.semantic ? "" : " · keyword only"}
                    </div>
                  </div>
                </div>
                <div className="knowledge-item-right">
                  {item.downloadable && <span className="badge badge-download"><Download size={11} /> Downloadable</span>}
                  {item.canDelete && <button className="btn-logout" onClick={() => deleteItem(item)}><Trash2 size={13} strokeWidth={1.6} /> Delete</button>}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === "analytics" && (
        <div className="admin-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
            <div>
              <h3>Analytics</h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "13px", marginTop: "2px" }}>Student question insights</p>
            </div>
            <button className="btn-secondary" onClick={loadAnalytics}>Refresh</button>
          </div>

          {loading && (
            <div className="empty-state">
              <span className="empty-icon"><Hourglass size={34} strokeWidth={1.3} /></span>
              <p>Loading analytics...</p>
            </div>
          )}

          {analytics && (
            <>
              <div className="stats-grid">
                {[
                  [analytics.totalQuestions, "Total questions"],
                  [analytics.unansweredCount, "Unanswered"],
                  [`${analytics.helpful} / ${analytics.unhelpful}`, "Helpful / not helpful"],
                  [analytics.averageLatencyMs ? `${(analytics.averageLatencyMs / 1000).toFixed(1)}s` : "–", "Average response time"],
                ].map(([value, label]) => (
                  <div className="stat-card" key={label}>
                    <div className="stat-number">{value}</div>
                    <div className="stat-label">{label}</div>
                  </div>
                ))}
              </div>

              {Object.keys(analytics.languages).length > 0 && (
                <p className="section-hint">
                  Languages: {Object.entries(analytics.languages).map(([name, count]) => `${name} ${count}`).join(" · ")}
                </p>
              )}

              <h4 className="list-title">Could not answer</h4>
              {analytics.unanswered.length ? questionList(analytics.unanswered, "unanswered")
                : <p className="question-meta">Nothing yet.</p>}

              <h4 className="list-title">Asked repeatedly</h4>
              {analytics.topQuestions.length ? questionList(analytics.topQuestions, "count")
                : <p className="question-meta">Questions asked 2+ times will appear here.</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default AdminPanel;