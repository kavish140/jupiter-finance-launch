import { createContext } from "react";

// Pages preview aliases and immutable deployment URLs have an extra DNS label.
export const isPreview = (host: string) => host.endsWith(".jupiterfastfinance.pages.dev");
export const PreviewContext = createContext(false);
