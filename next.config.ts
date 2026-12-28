import type { NextConfig } from "next";

/**
 * Identificador unico desta compilacao.
 *
 * O service worker usa este valor para nomear o cache. Sem ele o nome do
 * cache era fixo ("jota-brands-v1"), entao os arquivos de um deploy antigo
 * sobreviviam ao deploy novo e a pagina abria em branco ate alguem limpar
 * o cache na mao.
 *
 * Na Vercel usa o commit publicado; fora dela, o horario da compilacao.
 */
const buildId =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ??
  `local-${Date.now().toString(36)}`;

const nextConfig: NextConfig = {
  generateBuildId: async () => buildId,
  env: {
    NEXT_PUBLIC_BUILD_ID: buildId,
  },
};

export default nextConfig;
