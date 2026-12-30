// Apply the platform limiter before the Astro handler, including trailing-slash visits.
export const config = {
  path: ['/api/contact', '/api/contact/'],
  rateLimit: { windowLimit: 5, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
export default function contactLimit(_request: Request, context: { next(): Promise<Response> }) {
  return context.next();
}
