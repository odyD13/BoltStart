// @slot:imports

export default function App() {
  return (
    <main className="app-shell">
      <div className="app-card">
        <h1 className="app-title">{{projectName}}</h1>
        <p className="app-subtitle">
          Generated with BoltStart using the React + Vite + TypeScript base.
        </p>
      </div>
      {/* @slot:content */}
    </main>
  );
}
