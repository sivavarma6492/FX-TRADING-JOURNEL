import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import "./liquid.css";
import "./professional.css";
import "./sculpted.css";
import "./mobile-fit.css";
import { themeStore } from "./store/themeStore";

import {installMotionVisibility} from "./components/KineticVisual";
installMotionVisibility();
themeStore.init(); // set theme and accent before the first paint

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
