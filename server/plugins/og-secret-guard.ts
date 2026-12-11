/**
 * Fail closed when the OG signing secret is missing at runtime.
 *
 * The baked secret is blanked at build (see `nitro:config` in nuxt.config.ts),
 * so production relies on the NUXT_OG_IMAGE_SECRET env. Without it,
 * nuxt-og-image skips signature verification and renders any `/_og/*` URL
 * (CPU abuse, forged images on our domain). Crashing on boot makes the
 * healthcheck fail, so a Coolify rolling deploy keeps the previous container.
 */
export default defineNitroPlugin(() => {
  if (import.meta.dev || import.meta.prerender) return;
  const secret = useRuntimeConfig().ogImage?.secret;
  if (typeof secret !== "string" || secret.length === 0) {
    throw new Error(
      "[og-secret-guard] NUXT_OG_IMAGE_SECRET is not set. Refusing to start: OG URL signatures would not be verified.",
    );
  }
});
