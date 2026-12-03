import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Família do Pudim — PDV & Gestão",
    short_name: "FDP PDV",
    description:
      "Painel Administrativo, PDV, Controle de Caixa e Encomendas da Família do Pudim — Confeitaria Artesanal.",
    start_url: "/admin/pdv",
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
