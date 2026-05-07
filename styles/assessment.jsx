// Assessment-taking UI — candidate-side
const { useState: useS } = React;
const A = window.Icons;

// ─── BRIEF SCREEN ────────────────────────────────────────────────────────────
const BriefScreen = () => (
  <div className="brief" data-screen-label="Brief">
    <div className="brief-top">
      <div style={{display:'flex', alignItems:'center', gap: 12}}>
        <div className="lp-logo-mark"></div>
        <span style={{fontWeight: 600}}>CodeLens</span>
        <span style={{color:'var(--muted-2)', fontFamily:'Geist Mono, monospace', fontSize: 12}}>
          · Vector Labs · Sr. Backend Engineer
        </span>
      </div>
      <div style={{display:'flex', gap: 10, alignItems:'center'}}>
        <span style={{fontFamily:'Geist Mono, monospace', fontSize: 12, color:'var(--muted)'}}>
          Task 1 of 5
        </span>
        <button className="btn btn-outline btn-sm">Save & exit</button>
      </div>
    </div>
    <div className="brief-body">
      <div className="brief-inner">
        <span className="brief-eyebrow">Coding · Distributed Systems · 35 min</span>
        <h1>Fix the race condition <span className="serif">in the invoice batcher.</span></h1>

        <div className="brief-meta">
          <div className="brief-meta-item">
            <A.Clock size={15} style={{color:'var(--muted)'}}/>
            <div>
              <div className="label">Suggested time</div>
              <div style={{fontWeight: 500, marginTop: 2}}>35 minutes</div>
            </div>
          </div>
          <div className="brief-meta-divider"></div>
          <div className="brief-meta-item">
            <A.Code size={15} style={{color:'var(--muted)'}}/>
            <div>
              <div className="label">Stack</div>
              <div style={{fontWeight: 500, marginTop: 2}}>TypeScript · pnpm · Vitest</div>
            </div>
          </div>
          <div className="brief-meta-divider"></div>
          <div className="brief-meta-item">
            <A.Sparkle size={15} style={{color:'var(--muted)'}}/>
            <div>
              <div className="label">AI tools</div>
              <div style={{fontWeight: 500, marginTop: 2}}>Encouraged · provided</div>
            </div>
          </div>
          <div className="brief-meta-divider"></div>
          <div className="brief-meta-item">
            <A.Database size={15} style={{color:'var(--muted)'}}/>
            <div>
              <div className="label">Codebase</div>
              <div style={{fontWeight: 500, marginTop: 2}}>billing-service · 62k LOC</div>
            </div>
          </div>
        </div>

        <div className="brief-section">
          <h3>Context</h3>
          <p>
            Vector Labs runs a billing pipeline that batches invoices every 60 seconds.
            On-call has reported intermittent duplicate charges in production — roughly
            one in every ~4,000 batches. The on-call engineer narrowed it down to
            <code style={{fontFamily:'Geist Mono, monospace', fontSize: 13, padding:'1px 5px',
              background:'var(--bg-2)', borderRadius: 4, margin:'0 2px'}}>InvoiceBatcher.flush()</code>
            but had to hand it off at end-of-shift.
          </p>
          <p>
            The repo has a failing test that reproduces the bug
            (<code style={{fontFamily:'Geist Mono, monospace', fontSize: 13, padding:'1px 5px',
              background:'var(--bg-2)', borderRadius: 4, margin:'0 2px'}}>billing/batcher.test.ts</code>).
            Your job: ship a fix you'd be comfortable rolling out tonight.
          </p>
        </div>

        <div className="brief-section">
          <h3>What we're looking for</h3>
          <div className="brief-list">
            <div className="brief-list-item">
              <span className="brief-list-num">01</span>
              <div><strong style={{color:'var(--ink)'}}>A correct fix</strong> — the failing test passes, and you haven't broken the other 47.</div>
            </div>
            <div className="brief-list-item">
              <span className="brief-list-num">02</span>
              <div><strong style={{color:'var(--ink)'}}>Reasoning we can follow</strong> — a brief commit message or note explaining what was wrong and why your fix holds.</div>
            </div>
            <div className="brief-list-item">
              <span className="brief-list-num">03</span>
              <div><strong style={{color:'var(--ink)'}}>A regression guard</strong> — at least one test that would have caught this in CI.</div>
            </div>
            <div className="brief-list-item">
              <span className="brief-list-num">04</span>
              <div><strong style={{color:'var(--ink)'}}>Judgement with the agent</strong> — use it freely; we evaluate <em>how</em> you use it, not whether you do.</div>
            </div>
          </div>
        </div>

        <div className="brief-section">
          <h3>What we record</h3>
          <p style={{marginBottom: 4}}>
            Full transparency. Here's exactly what we capture during the assessment:
          </p>
          <div className="brief-record">
            <div className="brief-record-row">
              <A.Code size={15} style={{color:'var(--muted)'}}/>
              <div>
                <div className="label">AST diffs of your edits</div>
                <div className="desc">What changed, when. Not your raw keystrokes.</div>
              </div>
              <span className="yes">RECORDED</span>
            </div>
            <div className="brief-record-row">
              <A.Sparkle size={15} style={{color:'var(--muted)'}}/>
              <div>
                <div className="label">Agent prompts and responses</div>
                <div className="desc">For evaluating prompt quality and AI collaboration.</div>
              </div>
              <span className="yes">RECORDED</span>
            </div>
            <div className="brief-record-row">
              <A.Terminal size={15} style={{color:'var(--muted)'}}/>
              <div>
                <div className="label">Terminal commands & test runs</div>
                <div className="desc">To understand your debugging loop.</div>
              </div>
              <span className="yes">RECORDED</span>
            </div>
            <div className="brief-record-row">
              <A.Cpu size={15} style={{color:'var(--muted)'}}/>
              <div>
                <div className="label">Webcam, microphone, screen video</div>
                <div className="desc">We don't use facial proctoring.</div>
              </div>
              <span className="no">NOT RECORDED</span>
            </div>
          </div>
        </div>

        <div className="brief-cta">
          <button className="brief-cta-btn-primary">
            Start task <A.Arrow size={15}/>
          </button>
          <span className="brief-cta-meta">
            Timer starts when you open the editor · You can pause once for up to 5 minutes
          </span>
        </div>
      </div>
    </div>
  </div>
);

// ─── ASSESSMENT (MAIN IDE) ───────────────────────────────────────────────────
const Assessment = () => {
  const [tab, setTab] = useS('files');
  const [bottomTab, setBottomTab] = useS('tests');

  return (
    <div className="asm" data-screen-label="Assessment IDE">
      {/* Top status bar */}
      <div className="asm-top">
        <div className="asm-top-left">
          <div className="asm-brand">
            <div className="asm-brand-mark"></div>
            CodeLens
          </div>
          <span className="asm-divider-v"></span>
          <span style={{color:'var(--asm-muted)'}}>Vector Labs · Sr. Backend</span>
          <span className="asm-task-pill">
            <span className="num">Task 1/5</span>
            <span>·</span>
            <span>Fix race in InvoiceBatcher</span>
          </span>
        </div>
        <div className="asm-progress">
          <span className="asm-progress-dot active"></span>
          <span className="asm-progress-dot"></span>
          <span className="asm-progress-dot"></span>
          <span className="asm-progress-dot"></span>
          <span className="asm-progress-dot"></span>
        </div>
        <div className="asm-top-right">
          <span style={{color:'var(--asm-muted)'}}>P. Raghunathan · priya@—</span>
          <span className="asm-rec-badge">
            <span className="rec-dot"></span>
            REC
          </span>
          <span className="asm-timer">
            <span className="asm-timer-dot"></span>
            22:48
          </span>
          <button className="btn btn-outline btn-sm" style={{borderColor:'var(--asm-line-2)', color:'var(--asm-ink)', background:'transparent'}}>
            Submit task <A.Arrow size={12}/>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="asm-body">
        {/* Left: file tree */}
        <div className="asm-left">
          <div className="asm-left-tabs">
            <button className={`asm-left-tab ${tab==='files'?'active':''}`} onClick={()=>setTab('files')}>
              <A.Layout size={13}/> Files
            </button>
            <button className={`asm-left-tab ${tab==='brief'?'active':''}`} onClick={()=>setTab('brief')}>
              <A.Clipboard size={13}/> Brief
            </button>
          </div>
          <div className="asm-files">
            <div className="asm-files-header">
              <span>billing-service</span>
              <A.ChevDown size={11}/>
            </div>
            <div className="asm-file-row asm-folder asm-file-indent-1">
              <A.ChevDown size={11}/> src
            </div>
            <div className="asm-file-row asm-folder asm-file-indent-2">
              <A.ChevDown size={11}/> billing
            </div>
            <div className="asm-file-row active modified asm-file-indent-3">
              batcher.ts
            </div>
            <div className="asm-file-row asm-file-indent-3">batcher.test.ts</div>
            <div className="asm-file-row asm-file-indent-3">invoice.ts</div>
            <div className="asm-file-row asm-file-indent-3">queue.ts</div>
            <div className="asm-file-row asm-folder asm-file-indent-2">
              <A.ChevRight size={11}/> auth
            </div>
            <div className="asm-file-row asm-folder asm-file-indent-2">
              <A.ChevRight size={11}/> webhooks
            </div>
            <div className="asm-file-row asm-folder asm-file-indent-2">
              <A.ChevRight size={11}/> shared
            </div>
            <div className="asm-file-row asm-folder asm-file-indent-1">
              <A.ChevRight size={11}/> tests
            </div>
            <div className="asm-file-row asm-file-indent-1">package.json</div>
            <div className="asm-file-row asm-file-indent-1">tsconfig.json</div>
            <div className="asm-file-row asm-file-indent-1">README.md</div>

            <div className="asm-files-header" style={{marginTop: 16}}>
              <span>Open changes</span>
              <span style={{color:'var(--asm-amber)', fontFamily:'Geist Mono, monospace'}}>+12 −3</span>
            </div>
            <div className="asm-file-row modified asm-file-indent-1" style={{color:'var(--asm-amber)'}}>
              M batcher.ts
            </div>
          </div>
        </div>

        {/* Center: editor */}
        <div className="asm-center">
          <div className="asm-editor-tabs">
            <div className="asm-editor-tab active">
              <A.Code size={11}/> batcher.ts
              <span className="dot">●</span>
              <span className="x">×</span>
            </div>
            <div className="asm-editor-tab">
              <A.Code size={11}/> batcher.test.ts
              <span className="x">×</span>
            </div>
            <div className="asm-editor-tab">
              <A.Clipboard size={11}/> Task brief
              <span className="x">×</span>
            </div>
          </div>

          <div className="asm-editor-body">
            <div className="asm-gutter">
              {Array.from({length: 22}).map((_, i) => {
                const n = i + 38;
                const isAdded = n === 47 || n === 48 || n === 49 || n === 53;
                const isBp = n === 51;
                return (
                  <div key={n} className={`${isAdded?'added':''} ${isBp?'breakpoint':''}`}>{n}</div>
                );
              })}
            </div>
            <div className="asm-code">{`  `}<span className="kw">async</span> <span className="fn">flush</span>(): <span className="type">Promise</span>&lt;<span className="type">BatchResult</span>&gt; {'{'}
{`    `}<span className="kw">const</span> <span className="var">pending</span> = <span className="kw">this</span>.<span className="var">queue</span>.<span className="fn">drain</span>();
{`    `}<span className="kw">if</span> (<span className="var">pending</span>.<span className="var">length</span> === <span className="num">0</span>) <span className="kw">return</span> {'{'} processed: <span className="num">0</span> {'}'};

{`    `}<span className="com">// hot path: batch and ship to ledger</span>
<span className="added-line">{`    `}<span className="kw">const</span> <span className="var">release</span> = <span className="kw">await</span> <span className="kw">this</span>.<span className="var">mutex</span>.<span className="fn">acquire</span>();</span>
<span className="added-line">{`    `}<span className="kw">try</span> {'{'}</span>
<span className="added-line">{`      `}<span className="kw">const</span> <span className="var">claimed</span> = <span className="kw">this</span>.<span className="var">tracker</span>.<span className="fn">claim</span>(<span className="var">pending</span>);</span>
{`      `}<span className="kw">const</span> <span className="var">batched</span> = <span className="fn">groupByCustomer</span>(<span className="var">claimed</span>);
{`      `}<span className="kw">const</span> <span className="var">results</span> = <span className="kw">await</span> <span className="var">Promise</span>.<span className="fn">all</span>(
{`        `}<span className="var">batched</span>.<span className="fn">map</span>(<span className="var">b</span> =&gt; <span className="kw">this</span>.<span className="var">ledger</span>.<span className="fn">post</span>(<span className="var">b</span>))
{`      `});

<span className="added-line">{`      `}<span className="kw">await</span> <span className="kw">this</span>.<span className="var">tracker</span>.<span className="fn">commit</span>(<span className="var">claimed</span>);
{'      '}<span className="kw">return</span> {'{'} processed: <span className="var">claimed</span>.<span className="var">length</span> {'}'};</span>
{`    `}<span className="kw">} finally</span> {'{'}
{`      `}<span className="var">release</span>();
{`    `}{'}'}
{`  `}{'}'}

{`  `}<span className="com">// TODO(priya): add property test for concurrent flush()</span>
{`  `}<span className="com">// see batcher.test.ts:142 — verifies idempotency under k=8 concurrency</span>
              <span className="asm-cursor"></span>
            </div>
          </div>

          {/* Bottom pane: terminal / tests */}
          <div className="asm-bottom-pane">
            <div className="asm-bottom-tabs">
              <button className={`asm-bottom-tab ${bottomTab==='tests'?'active':''}`} onClick={()=>setBottomTab('tests')}>
                <A.Bolt size={11}/> Test Output <span className="badge pass">12 PASS</span>
              </button>
              <button className={`asm-bottom-tab ${bottomTab==='term'?'active':''}`} onClick={()=>setBottomTab('term')}>
                <A.Terminal size={11}/> Terminal
              </button>
              <button className={`asm-bottom-tab ${bottomTab==='probs'?'active':''}`} onClick={()=>setBottomTab('probs')}>
                Problems <span className="badge">0</span>
              </button>
              <div className="asm-bottom-actions">
                <button className="icon-btn" style={{color:'var(--asm-muted)'}}><A.More size={14}/></button>
              </div>
            </div>
            <div className="asm-bottom-body">
              <div className="asm-term-line"><span className="asm-term-prompt">$</span> pnpm test billing/batcher.test.ts</div>
              <div className="asm-term-line asm-term-muted"> RUN  v1.6.0  /workspace/billing-service</div>
              <div className="asm-term-line asm-term-muted"></div>
              <div className="asm-term-line asm-term-pass"> ✓ billing/batcher.test.ts (12 tests) <span className="asm-term-muted">1.42s</span></div>
              <div className="asm-term-line asm-term-muted">    ✓ flushes pending invoices in order</div>
              <div className="asm-term-line asm-term-muted">    ✓ groups by customer</div>
              <div className="asm-term-line asm-term-pass">    ✓ <span style={{color:'var(--asm-ink-2)'}}>is idempotent under concurrent flush()</span> <span className="asm-term-muted">812ms</span></div>
              <div className="asm-term-line asm-term-muted">    ✓ rolls back tracker on ledger failure</div>
              <div className="asm-term-line asm-term-muted">    ... 8 more</div>
              <div className="asm-term-line asm-term-muted"></div>
              <div className="asm-term-line"> Test Files  <span className="asm-term-pass">1 passed</span> (1)</div>
              <div className="asm-term-line">      Tests  <span className="asm-term-pass">12 passed</span> (12)</div>
              <div className="asm-term-line">   Duration  1.42s</div>
              <div className="asm-term-line asm-term-muted"></div>
              <div className="asm-term-line"><span className="asm-term-prompt">$</span> <span style={{color:'var(--asm-ink)'}}>git diff --stat</span></div>
              <div className="asm-term-line asm-term-muted"> billing/batcher.ts | <span className="asm-term-amber">15 +++++++++++----</span></div>
              <div className="asm-term-line asm-term-muted"> 1 file changed, <span className="asm-term-pass">12 insertions(+)</span>, <span className="asm-term-fail">3 deletions(-)</span></div>
              <div className="asm-term-line"><span className="asm-term-prompt">$</span> <span className="asm-cursor"></span></div>
            </div>
          </div>
        </div>

        {/* Right: agent panel */}
        <div className="asm-right">
          <div className="asm-right-head">
            <h4>
              <A.Sparkle size={14} style={{color:'var(--asm-blue)'}}/>
              Agent
            </h4>
            <span className="asm-model-pill">
              claude-sonnet-4.5
              <A.ChevDown size={10}/>
            </span>
          </div>
          <div className="asm-right-tabs">
            <span className="asm-right-tab active">Chat</span>
            <span className="asm-right-tab">History</span>
            <span className="asm-right-tab">Context</span>
          </div>

          <div className="asm-chat">
            <div className="asm-msg">
              <div className="asm-msg-avatar user">P</div>
              <div className="asm-msg-body">
                <div className="asm-msg-meta">You · 14:18</div>
                <div className="asm-msg-text">
                  trace where <code>InvoiceBatcher.flush</code> is called concurrently —
                  show me the lock acquisition order and any unprotected map writes
                </div>
              </div>
            </div>

            <div className="asm-msg">
              <div className="asm-msg-avatar agent">A</div>
              <div className="asm-msg-body">
                <div className="asm-msg-meta">
                  Agent · 14:18
                  <span style={{color:'var(--asm-muted-2)'}}>·</span>
                  <span style={{color:'var(--asm-muted-2)'}}>3 tool calls · 8.2s</span>
                </div>
                <div className="asm-msg-text">
                  Found two callers and one critical issue.
                </div>

                <div className="asm-tool-call">
                  <div className="asm-tool-call-head">
                    <A.Search size={11} style={{color:'var(--asm-blue)'}}/>
                    <span className="label">grep_callers</span>
                    <span className="args">("InvoiceBatcher.flush")</span>
                  </div>
                  <div className="asm-tool-call-body">{`→ scheduler/cron.ts:34 (every 60s)
→ webhooks/stripe.ts:87 (manual trigger)`}</div>
                </div>

                <div className="asm-msg-text" style={{marginTop: 10}}>
                  Both callers can race. <code>flush()</code> calls <code>queue.drain()</code> which
                  copies <code>pending[]</code> but <strong>doesn't atomically clear it</strong> —
                  if a webhook fires while cron is mid-flush, both observe the same items.
                </div>
                <div className="asm-msg-text" style={{marginTop: 8}}>
                  Two unprotected writes in <code>tracker.claim()</code> at line 51 also TOCTOU
                  between the read and the splice.
                </div>
                <div className="asm-msg-text" style={{marginTop: 8, color: 'var(--asm-ink-2)'}}>
                  Fix sketch: wrap <code>flush()</code> in a per-instance mutex, and have
                  <code>tracker.claim()</code> use a swap-and-clear pattern.
                </div>
                <div className="asm-msg-actions">
                  <button className="asm-msg-action primary">Apply edit</button>
                  <button className="asm-msg-action">Show diff</button>
                  <button className="asm-msg-action">Save snippet</button>
                </div>
              </div>
            </div>

            <div className="asm-msg">
              <div className="asm-msg-avatar user">P</div>
              <div className="asm-msg-body">
                <div className="asm-msg-meta">You · 14:23</div>
                <div className="asm-msg-text">
                  applied. now write a property test that flushes 8 times concurrently
                  and asserts each invoice is processed exactly once
                </div>
              </div>
            </div>
          </div>

          <div className="asm-input">
            <div className="asm-input-box">
              <div className="asm-input-text">
                <span className="placeholder">Ask, edit, or @-mention a file…</span>
              </div>
              <div className="asm-input-foot">
                <div className="asm-context-chips">
                  <span className="asm-ctx"><A.Code size={10}/>batcher.ts</span>
                  <span className="asm-ctx"><A.Code size={10}/>batcher.test.ts</span>
                  <span className="asm-ctx" style={{color:'var(--asm-muted)'}}>+ context</span>
                </div>
                <button className="asm-input-send">
                  Send <span style={{fontFamily:'Geist Mono, monospace', fontSize: 10, opacity:0.7}}>⌘↵</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Proctoring foot bar */}
      <div className="asm-foot">
        <div className="asm-foot-item">
          <span className="asm-timer-dot" style={{background:'var(--asm-green)'}}></span>
          <span className="value" style={{color:'var(--asm-green)'}}>RECORDING</span>
        </div>
        <div className="asm-foot-item">
          <span className="label">EDITS</span><span className="value">47</span>
        </div>
        <div className="asm-foot-item">
          <span className="label">AGENT CALLS</span><span className="value">8</span>
        </div>
        <div className="asm-foot-item">
          <span className="label">TESTS RUN</span><span className="value">11</span>
        </div>
        <div className="asm-foot-item">
          <span className="label">PASTED LINES</span><span className="value">0</span>
        </div>
        <div className="asm-foot-item">
          <span className="label">FOCUS</span><span className="value" style={{color:'var(--asm-green)'}}>HIGH</span>
        </div>
        <div className="asm-foot-spacer"></div>
        <a className="asm-foot-link">What we record →</a>
        <span className="asm-divider-v"></span>
        <a className="asm-foot-link">Report an issue</a>
        <span className="asm-divider-v"></span>
        <a className="asm-foot-link">Pause (1 left)</a>
      </div>
    </div>
  );
};

// ─── DONE / SCORECARD ────────────────────────────────────────────────────────
const DoneScreen = () => (
  <div className="done" data-screen-label="Submitted">
    <div className="brief-top">
      <div style={{display:'flex', alignItems:'center', gap: 12}}>
        <div className="lp-logo-mark"></div>
        <span style={{fontWeight: 600}}>CodeLens</span>
      </div>
      <div style={{display:'flex', gap: 10, alignItems:'center'}}>
        <span style={{fontFamily:'Geist Mono, monospace', fontSize: 12, color:'var(--muted)'}}>
          Submitted · 2h 04m total
        </span>
      </div>
    </div>
    <div className="done-body">
      <div className="done-inner">
        <div className="done-head">
          <div>
            <span className="brief-eyebrow" style={{color:'oklch(0.45 0.1 145)'}}>
              ● ASSESSMENT COMPLETE
            </span>
            <h1>Nicely done, Priya. <span className="serif">Here's how you scored.</span></h1>
          </div>
          <p className="done-lede">
            Your submission has been packaged and shared with the Vector Labs hiring panel.
            Below is your personal scorecard — yours to keep, regardless of outcome.
          </p>
        </div>

        <div className="done-grid">
          <div className="done-panel">
            <div className="done-panel-head">
              <div>
                <h2>Skill breakdown</h2>
                <div className="done-panel-sub">Calibrated against 14,847 candidates for similar roles</div>
              </div>
              <span className="rec-pill rec-strong"><span className="dot"></span>Top 8%</span>
            </div>

            {[
              { label: "Coding ability", sub: "correctness, complexity, idiom", v: 94, p50: 71 },
              { label: "AI collaboration", sub: "delegation & verification balance", v: 96, p50: 64 },
              { label: "Prompt quality", sub: "specificity, context, constraints", v: 91, p50: 58 },
              { label: "Debugging speed", sub: "8.2 min average time-to-root-cause", v: 88, p50: 67 },
              { label: "Code review", sub: "catch rate, signal-to-noise", v: 90, p50: 72 },
              { label: "System design", sub: "tradeoffs, capacity, failure modes", v: 93, p50: 69 },
            ].map((s, i) => (
              <div key={i} className="done-skill">
                <div>
                  <div className="done-skill-label">{s.label}</div>
                  <div className="done-skill-sub">{s.sub}</div>
                </div>
                <div className="done-skill-bar">
                  <div className="done-skill-fill" style={{
                    width: `${s.v}%`,
                    background: s.v >= 85 ? 'var(--green)' : s.v >= 70 ? 'var(--blue)' : 'var(--amber)'
                  }}></div>
                  <div className="done-skill-cohort" style={{left: `${s.p50}%`}}></div>
                </div>
                <div className="done-skill-num">{s.v}</div>
              </div>
            ))}
          </div>

          <div style={{display:'flex', flexDirection:'column', gap: 24}}>
            <div className="done-panel">
              <div className="done-panel-head">
                <div>
                  <h2>What stood out</h2>
                  <div className="done-panel-sub">Three signals from your session</div>
                </div>
              </div>
              {[
                { t: "00:14", x: "Caught the off-by-one before the agent did" },
                { t: "00:38", x: "Refused an agent suggestion citing stale API context" },
                { t: "01:22", x: "Wrote 6 property tests unprompted" },
              ].map((s, i) => (
                <div key={i} style={{
                  display:'grid', gridTemplateColumns:'52px 1fr', gap: 12,
                  padding: '12px 0', borderTop: i ? '1px solid var(--line)' : 'none',
                  alignItems: 'flex-start'
                }}>
                  <span className="mono" style={{fontSize: 12, color:'var(--muted)', paddingTop: 2}}>{s.t}</span>
                  <span style={{fontSize: 13.5, color:'var(--ink-2)', lineHeight: 1.5}}>{s.x}</span>
                </div>
              ))}
            </div>

            <div className="done-panel">
              <div className="done-panel-head">
                <div>
                  <h2>What's next</h2>
                  <div className="done-panel-sub">Decision turnaround: ~2 business days</div>
                </div>
              </div>
              <p style={{fontSize: 13.5, color:'var(--ink-2)', lineHeight: 1.55, margin: '0 0 16px'}}>
                The Vector Labs panel will review your submission and reach out via email.
                Your scorecard travels with you — share it with other CodeLens-enabled teams.
              </p>
              <div style={{display:'flex', gap: 8}}>
                <button className="brief-cta-btn-primary" style={{padding:'10px 16px', fontSize: 13}}>
                  Share scorecard <A.Share size={12}/>
                </button>
                <button className="btn btn-outline btn-sm">Download PDF</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
);

window.AssessmentScreens = { BriefScreen, Assessment, DoneScreen };
