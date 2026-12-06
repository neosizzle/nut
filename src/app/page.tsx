import Link from 'next/link'
import { USE_FIXTURES } from '@/lib/pipeline/fixtures'
import Reveal from '@/components/Reveal'
import Logo from '@/components/Logo'
import Nav from '@/components/Nav'

export const dynamic = 'force-dynamic'

const HEADLINE = ['Turn', 'the', "world's", 'research', 'into', 'products', 'you', 'can']

const STEPS = [
  {
    letter: 'N',
    name: 'Navigate',
    color: 'var(--amber)',
    body: 'Survey the global literature for the strongest mechanisms, then try to break each one: weak evidence, failed replications, and whether it carries over to your population.',
    chips: ['Search', 'Break'],
  },
  {
    letter: 'U',
    name: 'Understand',
    color: 'var(--teal)',
    body: 'Mock real products, check who already sells them, and learn the science through a short reading plan and a tutor that knows every node in your tree.',
    chips: ['Mock', 'Compare', 'Educate'],
  },
  {
    letter: 'T',
    name: 'Transform',
    color: 'var(--coral)',
    body: 'Pass a timed oral defense, then build a runnable prototype, a pitch deck, and a report that cites every source behind it.',
    chips: ['Defend', 'Build'],
  },
]

const FLOW = ['Search', 'Break', 'Mock', 'Compare', 'Educate', 'Defend', 'Build']

export default function Home() {
  return (
    <>
      <Nav variant="site" />
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <span className="eyebrow">
              <b>NUT</b> Navigate · Understand · Transform
            </span>
            <h1>
              {HEADLINE.map((w, i) => (
                <span key={i}>
                  <span className="w" style={{ animationDelay: `${0.08 + i * 0.06}s` }}>
                    {w}
                  </span>{' '}
                </span>
              ))}
              <span className="w" style={{ animationDelay: `${0.08 + HEADLINE.length * 0.06}s` }}>
                <em className="grad">defend.</em>
              </span>
            </h1>
            <p className="sub">
              NUT searches the frontier, prunes what does not hold up, and walks you from paper to prototype — so you can
              explain, fix, and defend what you build.
            </p>
            <div className="ctas">
              <Link href="/app/new?demo=1" className="btn primary big">
                Try the demo →
              </Link>
              <Link href="/app" className="btn big">
                Open the app
              </Link>
            </div>
            {USE_FIXTURES && (
              <p className="faint small" style={{ marginTop: 18 }}>
                Fixture mode is on: demos replay cached research; other topics use synthetic test data. No model calls.
              </p>
            )}
          </div>
          <HeroTree />
        </div>
      </section>

      <section className="section" id="how">
        <div className="container">
          <Reveal className="section-head">
            <span className="kicker">How it works</span>
            <h2>
              From a hunch to a <em className="grad">defensible</em> build
            </h2>
            <p className="muted">
              Every idea grows into a branch of the tree. Weak branches get pruned as you go, and what survives is
              something you understand well enough to defend.
            </p>
          </Reveal>
          <div className="grid-3">
            {STEPS.map((s, i) => (
              <Reveal key={s.letter} delay={i * 0.12} className="card hover">
                <div className="letter serif" style={{ color: s.color }}>
                  {s.letter}
                </div>
                <h3>{s.name}</h3>
                <p className="muted">{s.body}</p>
                <div className="row">
                  {s.chips.map((c) => (
                    <span key={c} className="chip">
                      {c}
                    </span>
                  ))}
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal delay={0.2}>
            <div className="flow" style={{ marginTop: 44 }}>
              {FLOW.map((f, i) => (
                <span key={f} className="row" style={{ gap: 0 }}>
                  {i > 0 && <span className="link" />}
                  <span className={`chip ${f === 'Defend' ? 'gate' : ''}`}>{f}</span>
                </span>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section" id="features">
        <div className="container grid-3">
          <Reveal className="card hover">
            <div className="feature-art">
              <TypingArt />
            </div>
            <h3>One-click demo</h3>
            <p className="muted">
              Watch a project assemble from real cached papers, market evidence and competitors. Learn the research and download a sample build — with no replay cost.
            </p>
          </Reveal>
          <Reveal delay={0.1} className="card hover">
            <div className="feature-art">
              <ShareArt />
            </div>
            <h3>Shareable review</h3>
            <p className="muted">
              Send mentors a view-only link to the tree. Their comments show up in your project and shape your defense.
            </p>
          </Reveal>
          <Reveal delay={0.2} className="card hover">
            <div className="feature-art">
              <TimerArt />
            </div>
            <h3>Timed defense</h3>
            <p className="muted">
              Answer timed questions about your research before you build. Answers are scored against a rubric, with
              feedback on each one.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="section">
        <Reveal className="container cta-band">
          <span className="kicker">Ready when you are</span>
          <h2>
            Bring a topic. Leave with something you can <em className="grad">defend.</em>
          </h2>
          <div className="ctas">
            <Link href="/app" className="btn primary big">
              Open the app →
            </Link>
            <Link href="/app/new?demo=1" className="btn big">
              Watch the demo
            </Link>
          </div>
        </Reveal>
      </section>

      <footer className="footer">
        <div className="container spread">
          <span className="row">
            <Logo size={20} /> NUT — Navigate, Understand, Transform
          </span>
          <span>Every claim cited. Every build defended.</span>
        </div>
      </footer>
    </>
  )
}

/* ------------------------------------------------------------ hero art */

type Box = { x: number; y: number; tag: string; title: string; stage: string; cut?: boolean; win?: boolean; d: number }

const W = 150
const H = 46

const BOXES: Box[] = [
  { x: 185, y: 10, tag: 'ROOT', title: 'Early dementia screening', stage: 'var(--violet)', d: 0.2 },
  { x: 10, y: 120, tag: 'IDEA', title: 'Speech pause markers', stage: 'var(--amber)', d: 0.9 },
  { x: 185, y: 120, tag: 'IDEA', title: 'Pupil light reflex', stage: 'var(--amber)', d: 1.0 },
  { x: 360, y: 120, tag: 'BREAK · cut', title: 'Retinal scan AI', stage: 'var(--red)', cut: true, d: 1.4 },
  { x: 10, y: 240, tag: 'MOCK', title: 'Clinic voice check', stage: 'var(--teal)', d: 1.7 },
  { x: 185, y: 240, tag: 'MOCK', title: 'Phone pupil test', stage: 'var(--teal)', d: 1.8 },
  { x: 360, y: 240, tag: 'COMPARE · cut', title: 'Smart-glasses kit', stage: 'var(--red)', cut: true, d: 2.2 },
  { x: 160, y: 370, tag: 'BUILD', title: 'Pupil screening app', stage: 'var(--coral)', win: true, d: 2.6 },
]

function c(i: number, bottom: boolean) {
  const b = BOXES[i]
  return [b.x + (b.win ? 200 : W) / 2, bottom ? b.y + H : b.y] as const
}

function curve(a: number, b: number) {
  const [x1, y1] = c(a, true)
  const [x2, y2] = c(b, false)
  const m = (y1 + y2) / 2
  return `M${x1} ${y1} C${x1} ${m} ${x2} ${m} ${x2} ${y2}`
}

const EDGES: { from: number; to: number; cut?: boolean; d: number }[] = [
  { from: 0, to: 1, d: 0.5 },
  { from: 0, to: 2, d: 0.55 },
  { from: 0, to: 3, d: 0.6, cut: true },
  { from: 1, to: 4, d: 1.3 },
  { from: 2, to: 5, d: 1.35 },
  { from: 2, to: 6, d: 1.4, cut: true },
  { from: 5, to: 7, d: 2.1 },
]

const WIN_PATH = [curve(0, 2), curve(2, 5), curve(5, 7)]

function HeroTree() {
  return (
    <div className="hero-visual" aria-hidden>
      <svg viewBox="0 0 520 430">
        <defs>
          <linearGradient id="edge" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="420">
            <stop offset="0" stopColor="#a58bff" stopOpacity="0.8" />
            <stop offset="1" stopColor="#f6b65b" stopOpacity="0.9" />
          </linearGradient>
        </defs>
        {EDGES.map((e, i) => (
          <path
            key={i}
            d={curve(e.from, e.to)}
            className={`edge ${e.cut ? 'cut' : ''}`}
            style={{ animationDelay: `${e.d}s` }}
          />
        ))}
        {WIN_PATH.map((d, i) => (
          <circle key={i} r="3.2" className="pulse" opacity="0">
            <animate attributeName="opacity" values="0;1;1;0" dur="1.6s" begin={`${3.2 + i * 1.6}s`} repeatCount="indefinite" />
            <animateMotion dur="1.6s" path={d} begin={`${3.2 + i * 1.6}s`} repeatCount="indefinite" />
          </circle>
        ))}
        {BOXES.map((b, i) => {
          const w = b.win ? 200 : W
          return (
            <g
              key={i}
              className={`n ${b.cut ? 'cut' : ''} ${b.win ? 'win' : ''}`}
              style={{ animationDelay: `${b.d}s` }}
            >
              <rect x={b.x} y={b.y} width={w} height={H} rx="11" />
              <circle cx={b.x + 14} cy={b.y + 15} r="3" fill={b.stage} />
              <text x={b.x + 24} y={b.y + 18} className="tag" fill={b.stage} style={{ fill: b.stage }}>
                {b.tag}
              </text>
              <text x={b.x + 12} y={b.y + 35}>
                {b.title}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function TypingArt() {
  return (
    <svg viewBox="0 0 220 90" width="100%" height="100%">
      <rect x="20" y="28" width="180" height="34" rx="10" fill="rgba(0,0,0,.3)" stroke="rgba(246,182,91,.5)" />
      <text x="34" y="50" fill="#eceaf4" fontSize="12" fontFamily="var(--font-geist-mono)">
        <tspan>dengue early warning</tspan>
        <animate attributeName="opacity" values="0;1" dur="0.6s" fill="freeze" />
      </text>
      <rect x="186" y="37" width="2" height="16" fill="#f6b65b">
        <animate attributeName="opacity" values="1;0;1" dur="1s" repeatCount="indefinite" />
      </rect>
    </svg>
  )
}

function ShareArt() {
  return (
    <svg viewBox="0 0 220 90" width="100%" height="100%">
      <g>
        <rect x="30" y="16" width="120" height="26" rx="13" fill="rgba(255,255,255,.08)" />
        <circle cx="18" cy="29" r="9" fill="#4fe0c6" />
        <rect x="42" y="26" width="80" height="6" rx="3" fill="rgba(255,255,255,.3)" />
        <animateTransform attributeName="transform" type="translate" values="0 6;0 0" dur="0.8s" fill="freeze" />
      </g>
      <g>
        <rect x="70" y="50" width="130" height="26" rx="13" fill="rgba(246,182,91,.18)" />
        <circle cx="208" cy="63" r="9" fill="#f6b65b" />
        <rect x="84" y="60" width="96" height="6" rx="3" fill="rgba(246,182,91,.6)" />
        <animate attributeName="opacity" values="0;0;1" dur="1.4s" fill="freeze" />
      </g>
    </svg>
  )
}

function TimerArt() {
  const r = 28
  const len = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 220 90" width="100%" height="100%">
      <circle cx="110" cy="45" r={r} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="6" />
      <circle
        cx="110"
        cy="45"
        r={r}
        fill="none"
        stroke="url(#logo-g)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={len}
        transform="rotate(-90 110 45)"
      >
        <animate attributeName="stroke-dashoffset" values={`0;${len}`} dur="6s" repeatCount="indefinite" />
      </circle>
      <text x="110" y="50" textAnchor="middle" fill="#eceaf4" fontSize="13" fontFamily="var(--font-geist-mono)">
        1:30
      </text>
    </svg>
  )
}
