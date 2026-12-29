export function POST() {
  return Response.json(
    { error: 'Article uploads now use GitHub. See docs/content/article-upload-api.md.' },
    { status: 410, headers: { 'Cache-Control': 'no-store' } },
  );
}
