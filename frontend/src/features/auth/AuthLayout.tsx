import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <main className="auth-page">
    <section className="auth-story" aria-label="About Evently">
      <Link className="wordmark story-wordmark" to="/login"><span className="wordmark-mark" aria-hidden="true">e</span> Evently<span className="wordmark-dot">.</span></Link>
      <div className="story-content">
        <div className="story-eyebrow">YOUR NEXT EXPERIENCE STARTS HERE</div>
        <h1>Good moments<br />are better <em>together.</em></h1>
        <p>Discover what moves you. Book your place at the events you’ll be talking about long after they end.</p>
      </div>
      <div className="story-art" aria-hidden="true"><div className="art-ring art-ring-one" /><div className="art-ring art-ring-two" /><div className="art-orbit">✳</div><div className="art-ticket"><span className="art-ticket-top">EVENTLY <span>ADMIT ONE</span></span><strong>MAKE<br />IT A<br />MOMENT</strong><span className="art-ticket-bottom">GOOD TIMES AHEAD <span>↗</span></span></div></div>
      <p className="story-footer">Find it. Book it. Live it.</p>
    </section>
    <section className="auth-panel"><div className="auth-panel-inner"><Link className="wordmark mobile-wordmark" to="/login"><span className="wordmark-mark" aria-hidden="true">e</span> Evently<span className="wordmark-dot">.</span></Link>{children}</div></section>
  </main>
}
