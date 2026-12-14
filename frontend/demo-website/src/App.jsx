import { useEffect } from 'react';
import { initializeWebsiteTracking } from './services/trackingService.js';

function App() {
  useEffect(() => {
    void initializeWebsiteTracking(window.location.pathname);
  }, []);

  return (
    <main className="welcome-card">
      <p className="eyebrow">Insights for growing businesses</p>
      <h1>MarketPulse Demo Website</h1>
      <p>See how MarketPulse helps teams understand and reach their customers.</p>
    </main>
  );
}

export default App;
