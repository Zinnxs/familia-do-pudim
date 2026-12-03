import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Família do Pudim — Painel & PDV",
    short_name: "Família do Pudim",
    description:
      "Catálogo Online, Painel Administrativo e PDV da Família do Pudim — Confeitaria Artesanal.",
    start_url: "/admin/cardapio",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#F9F2EA",
    theme_color: "#440402",
    lang: "pt-BR",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
