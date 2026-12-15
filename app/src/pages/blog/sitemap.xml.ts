import type { APIRoute } from 'astro';
import { BLOG_POSTS } from '../../data/posts';

export const prerender = true;

const BASE_URL = 'https://telvy.net/blog/';

export const GET: APIRoute = () => {
  const urlsXml = BLOG_POSTS.map(
    (post) => `    <url>
        <loc>${BASE_URL}${post.slug}/</loc>
        <lastmod>${post.date}</lastmod>
        <changefreq>monthly</changefreq>
        <priority>0.5</priority>
    </url>`
  ).join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    <url>
        <loc>${BASE_URL}</loc>
        <changefreq>daily</changefreq>
        <priority>0.8</priority>
    </url>
${urlsXml}
</urlset>
`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8'
    }
  });
};
