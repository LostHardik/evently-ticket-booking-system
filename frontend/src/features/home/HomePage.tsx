import CustomerLayout from './CustomerLayout'

export default function HomePage() {
  return <CustomerLayout>
    <section className="home-hero" aria-labelledby="home-heading">
      <div className="customer-container hero-inner">
        <div className="hero-content">
          <p className="hero-eyebrow">DISCOVER WHAT'S NEXT</p>
          <h1 id="home-heading">Your next experience awaits.</h1>
          <p className="hero-description">Discover upcoming events and book your tickets.</p>
          <a className="hero-action" href="#upcoming-events">Explore Events <span aria-hidden="true">→</span></a>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-art-ring" />
          <div className="hero-art-ticket"><span>EVENTLY</span><span className="hero-art-star">✳</span></div>
        </div>
      </div>
    </section>

    <section className="upcoming-section customer-container" id="upcoming-events" aria-labelledby="upcoming-heading">
      <div className="section-heading">
        <p className="section-eyebrow">EXPLORE</p>
        <h2 id="upcoming-heading">Upcoming Events</h2>
      </div>
      <div className="events-empty-state">
        <span className="empty-state-symbol" aria-hidden="true">✳</span>
        <h3>More experiences are on their way</h3>
        <p>No upcoming events are available in the current frontend. Check back when event listings are connected.</p>
      </div>
    </section>
  </CustomerLayout>
}
