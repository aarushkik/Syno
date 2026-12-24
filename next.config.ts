import type { NextConfig } from "next";

const config: NextConfig = {
  turbopack: { root: import.meta.dirname },
  poweredByHeader: false,
  // The badge covers the buttons in the corner.
  devIndicators: false,
};

export default config;
