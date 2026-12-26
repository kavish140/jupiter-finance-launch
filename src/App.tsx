import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Routes, Route, Navigate } from "react-router-dom";

import { lazy, Suspense } from "react";
import ScrollToTop from "@/components/ScrollToTop";
import BackToTop from "@/components/BackToTop";

const Index = lazy(() => import("./pages/Index"));
const HomeLoan = lazy(() => import("./pages/HomeLoan"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogPost = lazy(() => import("./pages/BlogPost"));
const MulundMumbaiLoans = lazy(() => import("./pages/MulundMumbaiLoans"));
const ThaneLoans = lazy(() => import("./pages/ThaneLoans"));
const BhandupLoans = lazy(() => import("./pages/BhandupLoans"));
const GhatkoparLoans = lazy(() => import("./pages/GhatkoparLoans"));
const PowaiLoans = lazy(() => import("./pages/PowaiLoans"));
const LoanAgainstProperty = lazy(() => import("./pages/LoanAgainstProperty"));
const LoanAgainstMutualFunds = lazy(() => import("./pages/LoanAgainstMutualFunds"));
const HealthInsurance = lazy(() => import("./pages/HealthInsurance"));
const LifeInsurance = lazy(() => import("./pages/LifeInsurance"));
const MutualFundSIP = lazy(() => import("./pages/MutualFundSIP"));
const Careers = lazy(() => import("./pages/Careers"));
const Admin = lazy(() => import("./pages/Admin"));
const NotFound = lazy(() => import("./pages/NotFound"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const TermsConditions = lazy(() => import("./pages/TermsConditions"));
const Disclaimer = lazy(() => import("./pages/Disclaimer"));
const MetaAdsLP = lazy(() => import("./pages/MetaAdsLP"));
const MsmeLoan = lazy(() => import("./pages/MsmeLoan"));

export const createQueryClient = () => new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      gcTime: import.meta.env.SSR ? Infinity : 1000 * 60 * 10, // 10 minutes
    },
  },
});

const LoadingFallback = () => (
  <div className="flex items-center justify-center min-h-screen">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
  </div>
);

export const pages = {
  "/": Index,
  "/home-loan": HomeLoan,
  "/blog": Blog,
  "/blog/:slug": BlogPost,
  "/loan-against-property": LoanAgainstProperty,
  "/loan-against-mutual-funds": LoanAgainstMutualFunds,
  "/health-insurance": HealthInsurance,
  "/life-insurance": LifeInsurance,
  "/mutual-fund-sip": MutualFundSIP,
  "/mulund-mumbai-loans": MulundMumbaiLoans,
  "/loans-in-thane": ThaneLoans,
  "/loans-in-bhandup": BhandupLoans,
  "/loans-in-ghatkopar": GhatkoparLoans,
  "/loans-in-powai": PowaiLoans,
  "/careers": Careers,
  "/admin": Admin,
  "/privacy-policy": PrivacyPolicy,
  "/terms-and-conditions": TermsConditions,
  "/disclaimer": Disclaimer,
  "/lp/msme-loan-ad": MetaAdsLP,
  "/msme-loan": MsmeLoan,
  "*": NotFound,
};

export const redirects: Record<string, string> = {
  "/home_loan": "/home-loan",
  "/services": "/",
  "/about": "/#about",
  "/contact": "/#contact",
};

const App = ({ client }: { client: QueryClient }) => (
  <QueryClientProvider client={client}>
    <TooltipProvider>
      <Sonner />
      <BackToTop />
      <ScrollToTop />
      <Suspense fallback={<LoadingFallback />}>
        <Routes>
          {Object.entries(pages).map(([path, Page]) => (
            <Route key={path} path={path} element={<Page />} />
          ))}
          {Object.entries(redirects).map(([path, to]) => (
            <Route key={path} path={path} element={<Navigate to={to} replace />} />
          ))}
        </Routes>
      </Suspense>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
