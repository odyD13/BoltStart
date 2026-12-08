import { useCounterStore } from "../store/useCounterStore";

export function CounterDemo() {
  const { count, increment, decrement, reset } = useCounterStore();

  return (
    <section className="app-card">
      <h2 style={headingStyle}>Zustand Counter Store</h2>
      <p style={countStyle}>{count}</p>
      <div style={actionsStyle}>
        <button type="button" onClick={decrement} style={buttonStyle}>
          -1
        </button>
        <button type="button" onClick={reset} style={buttonStyle}>
          Reset
        </button>
        <button type="button" onClick={increment} style={primaryButtonStyle}>
          +1
        </button>
      </div>
    </section>
  );
}

const headingStyle = {
  margin: "0 0 0.75rem",
  fontSize: "1rem",
  fontWeight: 600,
  color: "#d4d4d8",
};

const countStyle = {
  margin: "0 0 1rem",
  fontSize: "2.25rem",
  fontWeight: 700,
  fontVariantNumeric: "tabular-nums" as const,
};

const actionsStyle = {
  display: "flex",
  gap: "0.5rem",
};

const buttonStyle = {
  padding: "0.5rem 0.9rem",
  borderRadius: "8px",
  border: "1px solid rgba(255,255,255,0.12)",
  background: "#1f222a",
  color: "#f4f4f5",
  cursor: "pointer",
  fontWeight: 500,
};

const primaryButtonStyle = {
  ...buttonStyle,
  background: "#6366f1",
  borderColor: "#6366f1",
};
