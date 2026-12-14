// src/App.tsx
import { useState, useEffect } from 'react';
import { ExperimentController } from './components/ExperimentController';
import { AdminPreview } from './components/AdminPreview';

function App() {
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    // Show preview page if ?preview=true query parameter is present AND running on localhost
    const params = new URLSearchParams(window.location.search);
    const isLocalhost = 
      window.location.hostname === 'localhost' || 
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname.startsWith('192.168.') ||
      window.location.hostname.startsWith('10.');

    if (params.has('preview') && isLocalhost) {
      setShowPreview(true);
    } else {
      setShowPreview(false);
    }
  }, []);

  return (
    <div className="w-screen min-h-screen bg-slate-50 text-slate-800 font-sans overflow-x-hidden">
      {showPreview ? (
        <AdminPreview />
      ) : (
        <ExperimentController />
      )}
    </div>
  );
}

export default App;
