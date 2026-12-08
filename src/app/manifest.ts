import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "IronPulse — Workout Tracker & Analytics",
    short_name: "IronPulse",
    description:
      "Plan custom training splits, log every set live, and track strength progression.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0c0f",
    theme_color: "#f97316",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
