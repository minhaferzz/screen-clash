import type { MetadataRoute } from "next";

/** Lets phones add the app to the home screen with its own name and icon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Screen Clash",
    short_name: "Screen Clash",
    description: "Pick, watch, rate, and award our movie nights.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0a0f",
    theme_color: "#0b0a0f",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
