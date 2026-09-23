import { useEffect, useState } from "react";
import { getOperators } from "../api/client";
import { HardHat, LogIn } from "lucide-react";

/**
 * Mock operator login (P0). Per the SRS, real auth isn't required for the
 * hackathon build -- but the app should still gate entry behind picking
 * your own identity rather than exposing every operator via a dashboard
 * dropdown, which reads as a debug tool rather than a real product.
 */
export default function Login({ onLogin }) {
  const [operators, setOperators] = useState([]);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getOperators()
      .then((ops) => {
        setOperators(ops);
        if (ops.length) setSelected(ops[0].operator_id);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleLogin = (e) => {
    e.preventDefault();
    if (!selected) return;
    onLogin(selected);
  };

  return (
    <div className="min-h-screen bg-[#090909] text-[#f5f5f0] flex items-center justify-center px-4">
      <form onSubmit={handleLogin} className="w-full max-w-sm rounded-[1.5rem] border border-white/[.09] bg-white/[.025] p-8">
        <div className="flex flex-col items-center gap-3 mb-8">
          <div className="flex h-10 w-10 items-center justify-center bg-[#fbbf24] font-black italic text-black text-lg">C</div>
          <h1 className="text-[11px] tracking-[.25em] text-white/70">CAT / OPERATOR COMPANION</h1>
          <p className="text-[10px] tracking-[.15em] text-white/35">SIGN IN TO VIEW YOUR SHIFT</p>
        </div>

        {loading ? (
          <div className="text-sm text-white/35 text-center py-4">Loading operators…</div>
        ) : (
          <>
            <label className="block text-[9px] tracking-[.2em] text-white/35 mb-2">OPERATOR ID</label>
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              className="w-full bg-white/[.03] border border-white/15 rounded-lg px-3 py-2.5 text-sm mb-6 text-white/80"
            >
              {operators.map((op) => (
                <option key={op.operator_id} value={op.operator_id}>
                  {op.operator_id} — {op.name} ({op.skill_level})
                </option>
              ))}
            </select>

            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2 bg-[#fbbf24] hover:bg-[#fbbf24]/90 text-black font-medium tracking-[.1em] rounded-lg px-4 py-2.5 text-xs"
            >
              <LogIn className="h-4 w-4" /> SIGN IN
            </button>
          </>
        )}

        <p className="text-[10px] text-white/25 text-center mt-6 tracking-[.05em]">
          Demo build — sign in as any operator, no password required.
        </p>
      </form>
    </div>
  );
}
