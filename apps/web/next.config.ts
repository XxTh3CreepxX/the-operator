import type { NextConfig } from "next";

// Static export: the dashboard is a client app talking to Supabase directly
// (RLS protects the data), so it can be hosted on any free static host.
const config: NextConfig = {
  output: "export",
  transpilePackages: ["@operator/shared-types"],
};

export default config;
