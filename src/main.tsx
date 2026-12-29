import { isPreview, PreviewContext } from "./lib/preview";
import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { hydrate } from "@tanstack/react-query";
import App, { createQueryClient } from "./App";
import "@fontsource/outfit/400.css";
import "@fontsource/outfit/500.css";
import "@fontsource/outfit/600.css";
import "@fontsource/outfit/700.css";
import "./index.css";

const root = document.getElementById("root")!;
const state = document.getElementById("page-data");
const client = createQueryClient();
if (state?.textContent) hydrate(client, JSON.parse(state.textContent));
const app = (
  <HelmetProvider>
    <BrowserRouter>
      <PreviewContext.Provider value={isPreview(window.location.hostname)}>
        <App client={client} />
      </PreviewContext.Provider>
    </BrowserRouter>
  </HelmetProvider>
);
if (state) hydrateRoot(root, app);
else createRoot(root).render(app);
