import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "PanelForge", short_name: "PanelForge", description: "Build your own SMM panel",
    start_url: "/", display: "standalone", background_color: "#ffffff", theme_color: "#000000",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] };
}
