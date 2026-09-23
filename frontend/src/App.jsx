import { useState } from "react";
import Login from "./pages/Login";
import Shell from "./pages/Shell";

function App() {
  const [operatorId, setOperatorId] = useState(() => {
    try {
      return sessionStorage.getItem("operatorId") || null;
    } catch {
      return null;
    }
  });

  const handleLogin = (id) => {
    setOperatorId(id);
    try {
      sessionStorage.setItem("operatorId", id);
    } catch {
      // ignore -- session just won't persist across a refresh
    }
  };

  const handleLogout = () => {
    setOperatorId(null);
    try {
      sessionStorage.removeItem("operatorId");
    } catch {
      // ignore
    }
  };

  if (!operatorId) {
    return <Login onLogin={handleLogin} />;
  }

  return <Shell operatorId={operatorId} onLogout={handleLogout} />;
}

export default App;
