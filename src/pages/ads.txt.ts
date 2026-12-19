/* global Response */
import type { APIRoute } from 'astro';
import { ADSENSE } from '~/config';
import { buildAdsTxtContent } from '~/utils/adsense';

export const GET: APIRoute = () => {
  const body = buildAdsTxtContent(ADSENSE);
  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
