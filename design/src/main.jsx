import React from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./components/features.css";
import App from "./App";
import { WinterProvider } from "./components/WinterTheme";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <WinterProvider>
      <App />
    </WinterProvider>
  </React.StrictMode>
);
