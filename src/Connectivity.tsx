import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import Mascot from "./Mascot";
import "./offline.css";

export default function Connectivity({
  children,
}: {
  children: React.ReactNode;
}) {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return (
    <>
      <div hidden={!online}>{children}</div>
      {!online && (
        <main className="offline-screen">
          <Mascot n={4} size={150} />
          <div className="offline-icon">
            <WifiOff size={20} />
          </div>
          <h1>We lost the connection</h1>
          <p>Reconnect to see your plans, messages, and community.</p>
          <button onClick={() => setOnline(navigator.onLine)}>Try again</button>
        </main>
      )}
    </>
  );
}
