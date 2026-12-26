import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "PanelForge", short_name: "PanelForge", description: "Build your own SMM panel",
    start_url: "/", display: "standalone", background_color: "#f4f6f3", theme_color: "#0f766e",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] };
}
