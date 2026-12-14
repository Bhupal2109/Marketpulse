function PlaceholderPage({ title, description }) {
  return (
    <section className="page-intro">
      <p className="page-kicker">MarketPulse workspace</p>
      <h2>{title}</h2>
      <p>{description}</p>
      <div className="placeholder-panel">
        <span className="placeholder-icon" aria-hidden="true">✦</span>
        <div>
          <h3>{title} is getting ready</h3>
          <p>This area will be available as the CRM features are added.</p>
        </div>
      </div>
    </section>
  );
}

export default PlaceholderPage;
