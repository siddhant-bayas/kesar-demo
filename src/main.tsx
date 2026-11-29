import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./SocialApp";
import Connectivity from "./Connectivity";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Connectivity>
      <App />
    </Connectivity>
  </StrictMode>,
);

if (
  "serviceWorker" in navigator &&
  import.meta.env.PROD &&
  location.protocol === "https:" &&
  location.hostname !== "localhost"
) {
  void navigator.serviceWorker.register(
    import.meta.env.BASE_URL + "service-worker.js",
  );
}
