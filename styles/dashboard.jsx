// Recruiter dashboard — candidate review screen
const { useState: useStateD } = React;
const D = window.Icons;

const CANDIDATES = [
  { id: 1, name: "Priya Raghunathan", role: "Sr. Backend · Python/Go", color: "blue", initials: "PR",
    overall: 92, coding: 94, ai: 96, prompt: 91, debug: 88, review: 90, system: 93,
    rec: "strong", time: "2h 04m", saved: true,
    debugTime: "8.2 min/bug", reviewDepth: "high",
    tags: ["distributed-systems", "kafka", "agents", "python"],
    confidence: 0.94,
    summary: "Top-decile across the board. Exceptional at decomposing tasks for the agent and verifying its output before committing. Strong system design with clear tradeoff reasoning.",
    signals: [
      { time: "00:14", text: "Caught a subtle off-by-one in seeded test before agent did", tag: "pos" },
      { time: "00:38", text: "Refused agent suggestion; cited stale API in context", tag: "pos" },
      { time: "01:22", text: "Wrote 6 property tests unprompted", tag: "pos" },
      { time: "01:51", text: "Submitted system design with capacity math", tag: "pos" },
    ]
  },
  { id: 2, name: "Marcus Velez", role: "Staff · Distributed Systems", color: "green", initials: "MV",
    overall: 88, coding: 91, ai: 78, prompt: 74, debug: 92, review: 95, system: 96,
    rec: "hire", time: "1h 58m",
    tags: ["systems", "rust", "review", "infra"],
    confidence: 0.86,
    summary: "Excellent system design and code review instincts. Lower AI collaboration — solves things himself before reaching for the agent. Fine for senior IC roles."
  },
  { id: 3, name: "Aisha Okonkwo", role: "Mid · Full-stack", color: "rose", initials: "AO",
    overall: 81, coding: 84, ai: 89, prompt: 86, debug: 79, review: 72, system: 75,
    rec: "hire", time: "2h 11m", tags: ["typescript", "next.js", "agents"], confidence: 0.79 },
  { id: 4, name: "Lin Wei", role: "Sr. Platform · Go", color: "teal", initials: "LW",
    overall: 79, coding: 82, ai: 71, prompt: 68, debug: 84, review: 81, system: 80,
    rec: "mixed", time: "2h 28m", tags: ["k8s", "go", "platform"], confidence: 0.71 },
  { id: 5, name: "Daniel Brookhaven", role: "Sr. Frontend · React", color: "purple", initials: "DB",
    overall: 74, coding: 79, ai: 81, prompt: 82, debug: 67, review: 70, system: 65,
    rec: "mixed", time: "1h 47m", tags: ["react", "perf", "agents"], confidence: 0.68 },
  { id: 6, name: "Sven Ostergaard", role: "Sr. Backend · Java", color: "blue", initials: "SO",
    overall: 71, coding: 75, ai: 58, prompt: 54, debug: 78, review: 73, system: 71,
    rec: "mixed", time: "2h 35m", tags: ["java", "spring", "jvm"], confidence: 0.62 },
  { id: 7, name: "Hannah Petrov", role: "Mid · Backend · Python", color: "rose", initials: "HP",
    overall: 68, coding: 72, ai: 64, prompt: 61, debug: 70, review: 65, system: 64,
    rec: "mixed", time: "2h 18m", tags: ["python", "fastapi"], confidence: 0.58 },
  { id: 8, name: "Trevor Akinyemi", role: "Sr. Backend · Node", color: "green", initials: "TA",
    overall: 61, coding: 64, ai: 72, prompt: 70, debug: 55, review: 52, system: 58,
    rec: "no", time: "1h 12m", tags: ["node", "agents"], confidence: 0.81 },
  { id: 9, name: "Kenji Yamada", role: "Mid · Full-stack", color: "teal", initials: "KY",
    overall: 54, coding: 58, ai: 49, prompt: 44, debug: 50, review: 56, system: 52,
    rec: "no", time: "2h 39m", tags: ["typescript"], confidence: 0.77 },
  { id: 10, name: "Olivia Marchetti", role: "Sr. Backend · Python", color: "purple", initials: "OM",
    overall: null, rec: "pending", time: "in progress", tags: ["python", "ml"] },
];

const RecPill = ({ rec }) => {
  const map = {
    strong: { cls: "rec-strong", t: "Strong Hire" },
    hire: { cls: "rec-hire", t: "Hire" },
    mixed: { cls: "rec-mixed", t: "Mixed Signal" },
    no: { cls: "rec-no", t: "No Hire" },
    pending: { cls: "rec-pending", t: "In Progress" },
  };
  const m = map[rec];
  return <span className={`rec-pill ${m.cls}`}><span className="dot"></span>{m.t}</span>;
};

const ScoreCell = ({ value, max = 100, color = "ink" }) => {
  if (value == null) return <span style={{color:'var(--muted-2)'}}>—</span>;
  const pct = (value / max) * 100;
  const c = value >= 85 ? "green" : value >= 70 ? "blue" : value >= 60 ? "amber" : "red";
  return (
    <span className="score">
      <span className="bar-track"><span className={`bar-fill ${c}`} style={{width: `${pct}%`}}></span></span>
      <span style={{width: 26, textAlign: 'right'}}>{value}</span>
    </span>
  );
};

const Spark = ({ vals = [3,5,4,6,7,5,8,7,9], color = "var(--ink-3)" }) => {
  const max = Math.max(...vals);
  return (
    <span className="spark">
      {vals.map((v, i) => (
        <span key={i} className="spark-bar"
              style={{height: `${(v/max)*100}%`, background: color, opacity: 0.4 + (i/vals.length)*0.6 }}></span>
      ))}
    </span>
  );
};

const Side = () => (
  <aside className="dash-side">
    <div className="dash-side-logo">
      <div className="lp-logo-mark"></div>
      <span>CodeLens</span>
    </div>
    <div className="dash-nav-item"><div className="dash-nav-item-left"><D.Layout size={15}/>Overview</div></div>
    <div className="dash-nav-item active">
      <div className="dash-nav-item-left"><D.Users size={15}/>Candidates</div>
      <span className="dash-nav-count">247</span>
    </div>
    <div className="dash-nav-item"><div className="dash-nav-item-left"><D.Briefcase size={15}/>Roles</div><span className="dash-nav-count">8</span></div>
    <div className="dash-nav-item"><div className="dash-nav-item-left"><D.Clipboard size={15}/>Assessments</div></div>
    <div className="dash-nav-item"><div className="dash-nav-item-left"><D.Calendar size={15}/>Interviews</div></div>

    <div className="dash-side-section">Insights</div>
    <div className="dash-nav-item"><div className="dash-nav-item-left"><D.TrendUp size={15}/>Cohort analysis</div></div>
    <div className="dash-nav-item"><div className="dash-nav-item-left"><D.Shield size={15}/>Bias audit</div></div>
    <div className="dash-nav-item"><div className="dash-nav-item-left"><D.Cpu size={15}/>Calibration</div></div>

    <div className="dash-side-section">Workspace</div>
    <div className="dash-nav-item"><div className="dash-nav-item-left"><D.Message size={15}/>Inbox</div><span className="dash-nav-count">3</span></div>
    <div className="dash-nav-item"><div className="dash-nav-item-left"><D.Settings size={15}/>Settings</div></div>

    <div className="dash-side-foot">
      <div className="avatar avatar-blue">EH</div>
      <div style={{flex:1, minWidth:0}}>
        <div style={{fontSize:13, fontWeight:500}}>Elena Hartwell</div>
        <div style={{fontSize:11, color:'var(--muted)'}}>Vector Labs · Eng</div>
      </div>
      <D.ChevDown size={14} style={{color:'var(--muted)'}}/>
    </div>
  </aside>
);

const TopBar = () => (
  <div className="dash-topbar">
    <div className="dash-breadcrumb">
      <span>Roles</span>
      <D.ChevRight size={12} className="dash-breadcrumb-sep"/>
      <span>Sr. Backend Engineer</span>
      <D.ChevRight size={12} className="dash-breadcrumb-sep"/>
      <span className="dash-breadcrumb-current">Cohort #142 · Q2 2026</span>
    </div>
    <div className="dash-search">
      <D.Search size={14}/>
      <span style={{flex:1}}>Search candidates, roles, signals…</span>
      <span className="dash-search-kbd">⌘K</span>
    </div>
    <div className="dash-top-actions">
      <button className="icon-btn"><D.Bell size={16}/></button>
      <button className="icon-btn"><D.Settings size={15}/></button>
      <button className="btn btn-primary btn-sm"><D.Sparkle size={13}/>Run AI shortlist</button>
    </div>
  </div>
);

const PageHead = () => (
  <div className="dash-page-head">
    <div className="dash-page-head-row">
      <div>
        <h1 className="dash-page-title">Sr. Backend Engineer · Cohort #142</h1>
        <div className="dash-page-meta">
          <span><span className="mono">247</span> candidates</span>
          <span style={{color:'var(--muted-2)'}}>·</span>
          <span><span className="mono">198</span> completed</span>
          <span style={{color:'var(--muted-2)'}}>·</span>
          <span>Calibrated against <span className="mono">last 200 hires</span></span>
          <span style={{color:'var(--muted-2)'}}>·</span>
          <span><D.Clock size={11} style={{display:'inline', marginRight:3, verticalAlign:'-1px'}}/>Updated 4 min ago</span>
        </div>
      </div>
      <div className="dash-page-actions">
        <button className="btn btn-outline btn-sm"><D.Share size={13}/>Share</button>
        <button className="btn btn-outline btn-sm"><D.External size={13}/>Export to ATS</button>
        <button className="btn btn-primary btn-sm">Schedule panel<D.Arrow size={13}/></button>
      </div>
    </div>
  </div>
);

const Filters = () => (
  <div className="dash-filters">
    <button className="chip active">All<span style={{opacity:0.6}}>247</span></button>
    <button className="chip">Strong Hire<span style={{opacity:0.6}}>12</span></button>
    <button className="chip">Hire<span style={{opacity:0.6}}>34</span></button>
    <button className="chip">Mixed<span style={{opacity:0.6}}>71</span></button>
    <button className="chip">No Hire<span style={{opacity:0.6}}>81</span></button>
    <span className="chip-divider"></span>
    <button className="chip"><D.Filter size={12}/>Score ≥ 80</button>
    <button className="chip">AI Collab ≥ 85</button>
    <button className="chip">+ Add filter</button>
    <span style={{marginLeft:'auto', fontSize:12, color:'var(--muted)'}}>
      Sort: <span style={{color:'var(--ink-2)'}}>Overall score · desc</span>
    </span>
  </div>
);

const Tabs = () => (
  <div className="tab-row">
    <div className="tab active">Candidates<span className="tab-count">247</span></div>
    <div className="tab">Pipeline</div>
    <div className="tab">Calibration</div>
    <div className="tab">Bias audit</div>
    <div className="tab">Rubric</div>
    <div className="tab">Settings</div>
  </div>
);

const Table = ({ selectedId, onSelect }) => (
  <table className="cand-table">
    <thead>
      <tr>
        <th style={{width: 28, paddingLeft: 24}}>
          <input type="checkbox" readOnly style={{accentColor: 'var(--ink)'}}/>
        </th>
        <th>Candidate</th>
        <th className="num">Overall</th>
        <th className="num">Coding</th>
        <th className="num">AI Collab</th>
        <th className="num">Prompt</th>
        <th className="num">Debug</th>
        <th className="num">Review</th>
        <th>Recommendation</th>
        <th className="num" style={{paddingRight: 24}}>Time</th>
      </tr>
    </thead>
    <tbody>
      {CANDIDATES.map(c => (
        <tr key={c.id}
            className={c.id === selectedId ? "selected" : ""}
            onClick={() => onSelect(c.id)}
            style={{cursor:'pointer'}}>
          <td style={{paddingLeft: 24}}>
            <input type="checkbox" readOnly style={{accentColor: 'var(--ink)'}}/>
          </td>
          <td>
            <div className="cand-name-cell">
              <div className={`avatar avatar-${c.color}`}>{c.initials || c.name.split(' ').map(n=>n[0]).slice(0,2).join('')}</div>
              <div>
                <div className="name">{c.name} {c.saved && <D.Star size={11} style={{color:'var(--amber)', verticalAlign:'-1px', marginLeft: 4}}/>}</div>
                <div className="role">{c.role}</div>
              </div>
            </div>
          </td>
          <td className="num">
            {c.overall != null ? (
              <span style={{display:'inline-flex', alignItems:'center', gap:8, justifyContent:'flex-end'}}>
                <Spark vals={[3,5,4,6,5,7,6,8,c.overall/12]}/>
                <span style={{fontWeight:600, fontSize: 13.5}}>{c.overall}</span>
              </span>
            ) : <span style={{color:'var(--muted-2)'}}>—</span>}
          </td>
          <td className="num"><ScoreCell value={c.coding}/></td>
          <td className="num"><ScoreCell value={c.ai}/></td>
          <td className="num"><ScoreCell value={c.prompt}/></td>
          <td className="num"><ScoreCell value={c.debug}/></td>
          <td className="num"><ScoreCell value={c.review}/></td>
          <td><RecPill rec={c.rec}/></td>
          <td className="num" style={{paddingRight: 24, color:'var(--muted)'}}>{c.time}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

const Metric = ({ label, sub, value, color = "ink" }) => (
  <div className="metric-row">
    <div>
      <div className="metric-label">{label}</div>
      {sub && <div className="metric-label-sub">{sub}</div>}
    </div>
    <div className="metric-value-row">
      <div className="metric-bar-track">
        <div className={`metric-bar-fill bar-fill ${color}`} style={{width: `${value}%`}}></div>
      </div>
      <span className="metric-num">{value}</span>
    </div>
  </div>
);

const DetailPanel = ({ candidate: c }) => {
  if (!c || c.overall == null) return (
    <div className="dash-detail-side">
      <div style={{padding: '40px 20px', textAlign:'center', color:'var(--muted)'}}>
        Select a candidate to review their breakdown.
      </div>
    </div>
  );
  return (
    <aside className="dash-detail-side">
      <div className="detail-head">
        <div className="detail-head-top">
          <div style={{display:'flex', gap: 12, alignItems:'center'}}>
            <div className={`avatar avatar-${c.color}`} style={{width: 42, height: 42, fontSize: 14}}>{c.initials}</div>
            <div>
              <h3 className="detail-name">{c.name}</h3>
              <div className="detail-sub">
                <span>{c.role}</span>
                <span className="detail-sub-dot"></span>
                <span className="mono">{c.time}</span>
              </div>
            </div>
          </div>
          <button className="icon-btn"><D.More size={16}/></button>
        </div>
        <div className="detail-overall">
          <span className="detail-overall-num">{c.overall}</span>
          <span className="detail-overall-out">/ 100</span>
          <span className="detail-overall-trend">
            <D.TrendUp size={11}/>+8 vs cohort
          </span>
        </div>
      </div>

      <div className="detail-body">
        <div className="rec-card">
          <div className="rec-card-head">
            <span className="rec-card-label">Hiring Recommendation</span>
            <RecPill rec={c.rec}/>
          </div>
          <div className="rec-card-text">
            <strong>{c.summary || "Solid technical candidate. Recommend advancing to onsite panel."}</strong>
          </div>
          <div className="rec-card-confidence">
            <span>Confidence</span>
            <span className="confidence-track">
              <span className="confidence-fill" style={{width: `${(c.confidence||0.7)*100}%`}}></span>
            </span>
            <span className="mono">{Math.round((c.confidence||0.7)*100)}%</span>
          </div>
        </div>

        <div className="detail-section">
          <div className="detail-section-title">
            <span>Skill Breakdown</span>
            <span className="mono" style={{textTransform:'none', letterSpacing:0}}>weighted</span>
          </div>
          <Metric label="Coding ability" sub="correctness, complexity, idiom" value={c.coding} color="green"/>
          <Metric label="AI collaboration" sub="when to delegate, when to verify" value={c.ai} color="blue"/>
          <Metric label="Prompt quality" sub="specificity, context, constraints" value={c.prompt} color="blue"/>
          <Metric label="Debugging speed" sub={c.debugTime || "time-to-root-cause"} value={c.debug} color="green"/>
          <Metric label="Code review" sub="catch rate, signal-to-noise" value={c.review} color="green"/>
          <Metric label="System design" sub="tradeoffs, capacity, failure modes" value={c.system} color="green"/>
        </div>

        {c.signals && (
          <div className="detail-section">
            <div className="detail-section-title">
              <span>Notable Signals</span>
              <span style={{textTransform:'none', letterSpacing:0, color:'var(--ink-3)', cursor:'pointer'}}>View timeline →</span>
            </div>
            {c.signals.map((s, i) => (
              <div key={i} className="signal-row">
                <span className="signal-time">{s.time}</span>
                <span className="signal-text">{s.text}</span>
                <span className={`signal-tag ${s.tag}`}>{s.tag.toUpperCase()}</span>
              </div>
            ))}
          </div>
        )}

        <div className="detail-section">
          <div className="detail-section-title"><span>Tags</span></div>
          <div className="tag-row">
            {c.tags.map(t => <span key={t} className="tag">{t}</span>)}
          </div>
        </div>
      </div>

      <div className="detail-foot">
        <button className="btn btn-outline btn-sm">Reject</button>
        <button className="btn btn-outline btn-sm"><D.Message size={12}/>Message</button>
        <button className="btn btn-primary btn-sm">Advance<D.Arrow size={12}/></button>
      </div>
    </aside>
  );
};

const Dashboard = () => {
  const [selected, setSelected] = useStateD(1);
  const cand = CANDIDATES.find(c => c.id === selected);
  return (
    <div className="dash">
      <Side/>
      <div className="dash-main">
        <TopBar/>
        <PageHead/>
        <Tabs/>
        <Filters/>
        <div className="dash-detail-shell">
          <div className="dash-detail-table-wrap">
            <Table selectedId={selected} onSelect={setSelected}/>
          </div>
          <DetailPanel candidate={cand}/>
        </div>
      </div>
    </div>
  );
};

window.Dashboard = Dashboard;
