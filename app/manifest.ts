import type { MetadataRoute } from "next";

/** Lets people install the site, so it gets its own icon and window. The pictures in public/ are drawn from app/icon.svg. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "Syntavi", short_name: "Syntavi",
    description: "Chat with different AI models in one place, and switch without losing your work.",
    start_url: "/", scope: "/", display: "standalone",
    background_color: "#fcfcfe", theme_color: "#17213f",
    icons: [
      { src: "/app-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-512.png", sizes: "512x512", type: "image/png" },
      // Phones cut this one into their own shape, so the drawing stays away from the edges.
      { src: "/app-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
