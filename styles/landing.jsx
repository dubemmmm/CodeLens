// Landing page sections for CodeLens
const { useState } = React;
const { Arrow, Check, Bell, Search, Sparkle, Code, Terminal, Cpu, Database, Lock,
        TrendUp, Shield, Bolt, Star, Play, Clock, ChevRight } = window.Icons;

const LpNav = () => (
  <nav className="lp-nav">
    <div style={{display:'flex', alignItems:'center', gap:48}}>
      <div className="lp-logo">
        <div className="lp-logo-mark"></div>
        <span>CodeLens</span>
      </div>
      <div className="lp-nav-links">
        <a href="#">Platform</a>
        <a href="#">Assessments</a>
        <a href="#">Pricing</a>
        <a href="#">Customers</a>
        <a href="#">Docs</a>
      </div>
    </div>
    <div className="lp-nav-cta">
      <button className="btn btn-ghost">Sign in</button>
      <button className="btn btn-outline">Book a demo</button>
      <button className="btn btn-primary">Start free trial<Arrow size={14}/></button>
    </div>
  </nav>
);

const Hero = () => (
  <section className="hero">
    <div className="hero-grid"></div>
    <div className="hero-inner">
      <div className="eyebrow">
        <span className="eyebrow-dot"></span>
        <span>v3.2 — Now scoring agentic IDE workflows</span>
      </div>
      <h1>
        Hire engineers who<br/>
        ship with AI, <span className="serif">not against it.</span>
      </h1>
      <p className="lede">
        CodeLens evaluates how candidates code, debug, design systems, and
        collaborate with agentic tools — in one realistic, fully proctored
        environment. No more take-homes that lie.
      </p>
      <div className="hero-cta">
        <button className="btn btn-primary btn-lg">Start free trial<Arrow size={15}/></button>
        <button className="btn btn-outline btn-lg"><Play size={13}/>Watch 90s tour</button>
        <span className="meta mono">no credit card · SOC 2 Type II</span>
      </div>
      <div className="logo-row">
        <span className="logo-row-label">Trusted by engineering teams at</span>
        <span className="logo-row-item">Vector Labs</span>
        <span className="logo-row-item">Northwind</span>
        <span className="logo-row-item">Helix.io</span>
        <span className="logo-row-item">Parallax</span>
        <span className="logo-row-item">Ramp Forward</span>
        <span className="logo-row-item">Foundry/9</span>
      </div>
    </div>
  </section>
);

const Benefits = () => {
  const items = [
    {
      n: "01", icon: <Cpu size={18}/>, t: "Signal, not theater",
      p: "Score real engineering behavior — how they investigate failures, prompt agents, and verify AI output — not LeetCode trivia.",
      stat: "73%", label: "REDUCTION IN BAD HIRES"
    },
    {
      n: "02", icon: <Bolt size={18}/>, t: "From inbox to shortlist in 48h",
      p: "Async assessments run in candidates' time zones. We parse, score, and rank — your panel only sees the top 10%.",
      stat: "12×", label: "FASTER TIME-TO-SHORTLIST"
    },
    {
      n: "03", icon: <Shield size={18}/>, t: "Proctoring built for agents",
      p: "Per-keystroke telemetry, model-call attribution, and prompt provenance. Catches paste-bombs and ghost models cleanly.",
      stat: "0.4%", label: "FALSE-POSITIVE FLAG RATE"
    },
    {
      n: "04", icon: <Code size={18}/>, t: "Six skills, one rubric",
      p: "Coding, debugging, system design, code review, prompt quality, and AI collaboration — all weighted to your team's bar.",
      stat: "6", label: "CALIBRATED DIMENSIONS"
    },
    {
      n: "05", icon: <Database size={18}/>, t: "Calibrated against your bar",
      p: "We benchmark new candidates against your last 200 hires and rejects, so scores mean the same thing across panels.",
      stat: "94%", label: "PANEL AGREEMENT"
    },
    {
      n: "06", icon: <Lock size={18}/>, t: "Defensibly fair",
      p: "Bias audits per cohort, transparent rubrics, and audit logs your legal team can stand behind. EEOC-ready exports.",
      stat: "SOC 2", label: "TYPE II + ISO 27001"
    },
  ];
  return (
    <section className="section">
      <div style={{maxWidth: 1100, margin: '0 auto'}}>
        <span className="section-tag">For Hiring Teams</span>
        <h2 className="section-title">
          Stop guessing if a candidate <span className="serif">can actually do the job.</span>
        </h2>
        <p className="section-sub">
          CodeLens replaces the take-home and the whiteboard with one assessment that
          mirrors how your engineers actually work in 2026 — humans and agents, together.
        </p>
        <div className="benefits">
          {items.map((b, i) => (
            <div key={i} className="benefit">
              <div style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
                <span className="benefit-num">{b.n}</span>
                <span style={{color:'var(--ink-3)'}}>{b.icon}</span>
              </div>
              <h3>{b.t}</h3>
              <p>{b.p}</p>
              <div className="benefit-stat">
                <span className="benefit-stat-num">{b.stat}</span>
                <span className="benefit-stat-label">{b.label}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

const Terminal_ = () => (
  <div className="terminal">
    <div className="terminal-bar">
      <span className="terminal-dot"></span>
      <span className="terminal-dot"></span>
      <span className="terminal-dot"></span>
      <span className="terminal-bar-title">candidate-runtime · billing-service · main</span>
    </div>
    <div className="terminal-body">
      <div className="term-line">
        <span className="term-muted">→</span>
        <span><span className="term-muted">// task:</span> fix race condition in invoice batcher</span>
      </div>
      <div className="term-line">
        <span className="term-prompt">$</span>
        <span>git checkout -b fix/invoice-batcher-race</span>
      </div>
      <div className="term-line">
        <span className="term-prompt">$</span>
        <span>pnpm test billing/batcher.test.ts</span>
      </div>
      <div className="term-line">
        <span className="term-muted">  ✗</span>
        <span className="term-amber">2 failed · expected idempotent batch, got duplicates</span>
      </div>

      <div className="term-block ai">
        <div style={{color:'var(--blue)', marginBottom: 4}}>▸ asked agent · 14:22:08</div>
        <div>"trace where InvoiceBatcher.flush is called concurrently — show me<br/>the lock acquisition order and any unprotected map writes"</div>
      </div>

      <div className="term-line">
        <span className="term-muted">  ↳</span>
        <span className="term-muted">agent located 2 unguarded writes in flush() and a TOCTOU on pending[]</span>
      </div>
      <div className="term-line">
        <span className="term-prompt-blue">›</span>
        <span>edit billing/batcher.ts +12 −3</span>
      </div>
      <div className="term-line">
        <span className="term-prompt">$</span>
        <span>pnpm test billing/batcher.test.ts</span>
      </div>
      <div className="term-line">
        <span className="term-muted">  ✓</span>
        <span className="term-green">12 passed in 1.4s</span>
      </div>
      <div className="term-line">
        <span className="term-prompt">$</span>
        <span className="term-typing">git commit -m "guard flush() with mutex; add property test"</span>
      </div>
    </div>
  </div>
);

const Candidate = () => {
  const steps = [
    { n: "01", t: "Realistic codebase",
      d: "Candidates clone a 60k-line monorepo with real test suites, real CI, and seeded bugs." },
    { n: "02", t: "Bring your tools",
      d: "VS Code, Cursor, Zed, JetBrains — all supported. Use the agent you'd use on day one." },
    { n: "03", t: "Open-ended tasks",
      d: "Five scenarios mixing greenfield, debugging, refactor, design, and review. 90 minutes." },
    { n: "04", t: "Telemetry, not screen-recording",
      d: "We record AST diffs, agent prompts, and reasoning — not their face or screen." },
    { n: "05", t: "Instant, useful feedback",
      d: "Every candidate gets a personalized scorecard. The good ones come back." },
  ];
  const [active, setActive] = useState(1);
  return (
    <section className="section cand-section">
      <div style={{maxWidth: 1100, margin: '0 auto'}}>
        <span className="section-tag">Candidate Experience</span>
        <h2 className="section-title">
          An assessment that <span className="serif">respects their craft.</span>
        </h2>
        <p className="section-sub">
          The best engineers won't grind LeetCode for your job. We built something they'll
          actually want to take — and that gives you better signal regardless.
        </p>
        <div className="cand-flow">
          <div className="cand-steps">
            {steps.map((s, i) => (
              <div key={i} className={`cand-step ${i === active ? '' : 'inactive'}`}
                   onClick={() => setActive(i)}>
                <span className="cand-step-num">{s.n}</span>
                <div>
                  <h4>{s.t}</h4>
                  <p>{s.d}</p>
                </div>
              </div>
            ))}
          </div>
          <Terminal_/>
        </div>
      </div>
    </section>
  );
};

const DashPreviewSection = ({ children }) => (
  <section className="section dash-preview-section">
    <div style={{maxWidth: 1280, margin: '0 auto'}}>
      <span className="section-tag">Recruiter Dashboard</span>
      <h2 className="section-title">
        Six dimensions, one decision. <span className="serif">In under five minutes.</span>
      </h2>
      <p className="section-sub">
        Every candidate gets the same rubric, the same weights, and the same defensible
        recommendation. Compare across cohorts; export to your ATS in one click.
      </p>
      <div className="dash-preview-shell">
        <div className="dash-preview-frame">{children}</div>
      </div>
    </div>
  </section>
);

const Cta = () => (
  <section className="cta-section">
    <div className="cta-grid"></div>
    <div style={{position:'relative'}}>
      <h2>Hire the engineers <span className="serif">building the next stack.</span></h2>
      <p>Free for your first 25 candidates. No procurement loop. No overage fees.
         Set up in an afternoon.</p>
      <div className="cta-buttons">
        <button className="btn btn-light btn-lg">Start free trial<Arrow size={15}/></button>
        <button className="btn btn-dark-outline btn-lg">Talk to engineering</button>
      </div>
    </div>
  </section>
);

const Footer = () => (
  <footer className="footer">
    <div style={{display:'flex', alignItems:'center', gap:14}}>
      <div className="lp-logo-mark"></div>
      <span>CodeLens · © 2026</span>
    </div>
    <div className="footer-links">
      <a href="#">Security</a>
      <a href="#">Privacy</a>
      <a href="#">Status</a>
      <a href="#">Changelog</a>
      <a href="#">Careers</a>
    </div>
  </footer>
);

window.Landing = { LpNav, Hero, Benefits, Candidate, DashPreviewSection, Cta, Footer };
