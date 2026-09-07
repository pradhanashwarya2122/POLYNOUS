import { useEffect, useMemo, useRef, useState } from "react";
import "./ResearchEngineV2.css";

/*
 * ResearchEngineV2 - restrained, editorial redesign of the Research Engine.
 *
 * Design vocabulary matches AgenticDebateLive + ReportShell:
 *   - Editorial serif (DM Serif Display) for the headline moments
 *   - ONE accent color (violet), one good (green), one warn (amber)
 *   - Answer streams into a hero tile; pipeline is a slim strip beside it
 *   - No three.js orb, no particle halos, no "neural" chrome
 *   - Sources render as chip strip with real favicons
 *   - Cost and grounded-sentence count are surfaced as chips, not buried
 *
 * Consumes the same `data` shape the legacy NeuralResearchEngine uses so we
 * can slot it in behind the admin preview flag without touching the SSE
 * consumer. If no `data` prop is provided, a small internal demo drives the
 * layout so admins can review the visual language against real content.
 */

const PIPE = [
  { key: "Search",    label: "Search",    hint: "web + graph retrieval" },
  { key: "Summarise", label: "Summarise", hint: "distill per source" },
  { key: "Critic",    label: "Critic",    hint: "contradiction hunt" },
  { key: "Writer",    label: "Writer",    hint: "grounded synthesis" },
];

const DEMO = {
  progress: 62,
  agents: {
    Search:    { progress: 100, stats: [["sources", "12"], ["depth", "≈ 2,300"]], recentSources: [
      { domain: "nature.com", title: "Advances in mRNA delivery for oncology", url: "https://nature.com", score: "0.94" },
      { domain: "who.int", title: "WHO position paper 2026: mRNA-based platforms", url: "https://who.int", score: "0.91" },
      { domain: "nih.gov", title: "PubMed: NIH-funded delivery studies, 2023-2025", url: "https://nih.gov", score: "0.89" },
    ]},
    Summarise: { progress: 100, stats: [["extracted", "8 claims"], ["avg length", "184 chars"]], notes: [
      "Lipid-nanoparticle delivery remains the dominant approach; alternative carriers still early-stage.",
      "Recent RCTs show incremental gains on solid tumors, larger gains in hematologic cancers.",
      "Manufacturing cost per dose has dropped ~34% since 2023 across three vendors.",
    ]},
    Critic:    { progress: 78, stats: [["flagged", "2"], ["hallucination", "0"], ["ungrounded", "1"]], checklist: [
      { text: "Sample sizes vary widely (n=42 to n=1,180)", tone: "warn" },
      { text: "Two secondary sources cite the same primary; check independence", tone: "warn" },
      { text: "Cost figure is directly cited from a vendor filing", tone: "good" },
    ]},
    Writer:    { progress: 24, stats: [["drafted", "128 words"], ["cited", "6/6"]], draft: "" },
  },
  telemetry: { tokens: 4820, cost: 0.008, model: "gpt-4o", elapsed: 12.4 },
  question: "What is the current state of mRNA-based cancer therapies?",
};

const STREAM_ANSWER = [
  "Recent published trials suggest mRNA-based cancer therapies have moved from proof-of-concept into measurable clinical benefit, particularly for hematologic cancers [2][3].",
  "Solid-tumor responses remain more modest and highly heterogeneous, with sample sizes ranging from 42 to 1,180 across the papers surveyed [1].",
  "Manufacturing cost per dose has fallen roughly 34% since 2023, driven by lipid-nanoparticle process improvements across three vendors [4].",
  "Two secondary sources trace back to the same primary trial; the surveyed corpus is smaller than its citation count implies [5].",
];

function useTypewriter(fullText, speed = 30) {
  const [i, setI] = useState(0);
  useEffect(() => { setI(0); }, [fullText]);
  useEffect(() => {
    if (i >= fullText.length) return;
    const t = setTimeout(() => setI((n) => Math.min(fullText.length, n + Math.max(1, Math.floor(speed / 8)))), speed);
    return () => clearTimeout(t);
  }, [i, fullText, speed]);
  return { text: fullText.slice(0, i), typing: i < fullText.length };
}

function stateFor(progress) {
  if (progress >= 100) return "done";
  if (progress > 0) return "run";
  return "idle";
}

function CostChip({ cost, tokens }) {
  if (cost == null && tokens == null) return null;
  const val = cost ? "$" + Number(cost).toFixed(4) : (tokens ? Number(tokens).toLocaleString() + " tok" : "free");
  return (
    <div className="rev-chip">
      <span className="rev-chip-k">This run</span>
      <span className="rev-chip-v">{val}</span>
    </div>
  );
}

function PipelineStrip({ agents, progress }) {
  return (
    <div className="rev-pipe">
      <div className="rev-pipe-h">
        <span className="rev-kicker">Pipeline</span>
        <span className="rev-pipe-pct">{Math.round(progress || 0)}%</span>
      </div>
      <div className="rev-pipe-track">
        <span style={{ width: (progress || 0) + "%" }} />
      </div>
      <div className="rev-pipe-stages">
        {PIPE.map((s, i) => {
          const p = agents[s.key] || {};
          const state = stateFor(p.progress);
          return (
            <div key={s.key} className={"rev-stage state-" + state}>
              <div className="rev-stage-idx">{String(i + 1).padStart(2, "0")}</div>
              <div className="rev-stage-body">
                <div className="rev-stage-name">
                  {s.label}
                  <span className="rev-stage-dot" />
                </div>
                <div className="rev-stage-hint">{s.hint}</div>
                <div className="rev-stage-bar"><span style={{ width: (p.progress || 0) + "%" }} /></div>
                {p.stats && p.stats.length > 0 && (
                  <div className="rev-stage-stats">
                    {p.stats.slice(0, 2).map(([k, v]) => (
                      <div key={k}><span>{k}</span><b>{v}</b></div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SourceStrip({ sources }) {
  if (!sources || sources.length === 0) return null;
  return (
    <div className="rev-sources">
      <div className="rev-sources-h"><span className="rev-kicker">Sources fetched</span><b>{sources.length}</b></div>
      <div className="rev-source-list">
        {sources.map((s, i) => (
          <a key={i} href={s.url || "#"} target="_blank" rel="noopener noreferrer"
             className="rev-src" title={s.title}>
            <img alt="" src={`https://www.google.com/s2/favicons?domain=${s.domain}&sz=32`}
                 onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />
            <div className="rev-src-body">
              <div className="rev-src-dom">{s.domain}</div>
              <div className="rev-src-t">{s.title}</div>
            </div>
            {s.score && <span className="rev-src-score">{s.score}</span>}
          </a>
        ))}
      </div>
    </div>
  );
}

function CriticList({ items }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="rev-critic">
      <span className="rev-kicker">Critic pass</span>
      <ul>
        {items.map((it, i) => (
          <li key={i} className={"tone-" + (it.tone || "run")}>
            <span className="rev-crit-glyph">{it.tone === "good" ? "✓" : it.tone === "warn" ? "!" : "·"}</span>
            <span>{it.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ResearchEngineV2({ data: dataProp, question: questionProp, onComplete }) {
  const data = dataProp || DEMO;
  const question = questionProp || data.question || "Untitled research question";
  const agents = data.agents || {};
  const critic = agents.Critic || {};

  // Sentence-by-sentence streaming for the demo mode. Real runs will drive
  // this from the caller and skip the internal streamer.
  const [sentIdx, setSentIdx] = useState(0);
  const currentSent = STREAM_ANSWER[sentIdx] || "";
  const { text: streaming, typing } = useTypewriter(currentSent, 22);
  useEffect(() => {
    if (dataProp) return; // only auto-advance in demo mode
    if (!typing && sentIdx < STREAM_ANSWER.length - 1) {
      const t = setTimeout(() => setSentIdx((n) => n + 1), 420);
      return () => clearTimeout(t);
    }
    if (!typing && sentIdx === STREAM_ANSWER.length - 1) {
      const t = setTimeout(() => { onComplete && onComplete(); }, 1400);
      return () => clearTimeout(t);
    }
  }, [typing, sentIdx, dataProp, onComplete]);

  const finalizedSentences = STREAM_ANSWER.slice(0, sentIdx);
  const answer = agents.Writer && agents.Writer.draft
    ? agents.Writer.draft
    : [...finalizedSentences, streaming].filter(Boolean).join(" ");

  const grounded = useMemo(() => {
    const sents = String(answer).split(/(?<=[.!?])\s+/).filter(Boolean);
    if (!sents.length) return { grounded: 0, total: 0, pct: 0 };
    const g = sents.filter((s) => /\[\d+\]/.test(s)).length;
    return { grounded: g, total: sents.length, pct: Math.round((g / sents.length) * 100) };
  }, [answer]);

  return (
    <div className="rev">
      <header className="rev-head">
        <div>
          <div className="rev-eyebrow">
            <span className="rev-dot" data-state={typing ? "run" : "done"} />
            RESEARCH PIPELINE
          </div>
          <h1 className="rev-question">{question}</h1>
        </div>
        <div className="rev-meta">
          <CostChip cost={data.telemetry?.cost} tokens={data.telemetry?.tokens} />
          <div className="rev-chip">
            <span className="rev-chip-k">Model</span>
            <span className="rev-chip-v">{data.telemetry?.model || "gpt-4o"}</span>
          </div>
          <div className="rev-chip">
            <span className="rev-chip-k">Grounded</span>
            <span className="rev-chip-v">{grounded.grounded}/{grounded.total || "—"} sentences</span>
          </div>
        </div>
      </header>

      <div className="rev-grid">
        <section className="rev-answer">
          <div className="rev-answer-h">
            <span className="rev-kicker">Answer</span>
            {typing && <span className="rev-live"><span/> LIVE</span>}
          </div>
          <div className="rev-answer-body">
            {finalizedSentences.map((s, i) => (
              <p key={i} className="rev-sent rev-sent-in">{renderCites(s)}</p>
            ))}
            {typing && (
              <p className="rev-sent rev-sent-live">
                {renderCites(streaming)}<span className="rev-caret" />
              </p>
            )}
            {!answer && (
              <p className="rev-empty">The answer will start streaming here as soon as the writer stage begins.</p>
            )}
          </div>
        </section>

        <aside className="rev-side">
          <PipelineStrip agents={agents} progress={data.progress} />
          <SourceStrip sources={(agents.Search && agents.Search.recentSources) || []} />
          <CriticList items={critic.checklist} />
        </aside>
      </div>
    </div>
  );
}

function renderCites(text) {
  // Turn [n] citation markers into small styled pills without dangerouslySetInnerHTML.
  const parts = [];
  const re = /\[(\d+)\]/g;
  let last = 0, m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    parts.push(<sup key={parts.length} className="rev-cite">[{m[1]}]</sup>);
    last = re.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
