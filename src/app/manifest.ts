import type { MetadataRoute } from "next";

// Lets people add MakanFirst to their Home Screen. On iPhone this is needed before reminders can work.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MakanFirst",
    short_name: "MakanFirst",
    description: "Track when your food goes off and use it first.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#059669",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
