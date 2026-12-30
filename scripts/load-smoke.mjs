const origin = process.env.LOAD_ORIGIN || 'http://localhost:4000';
const count = Number(process.env.LOAD_REQUESTS || 100),
  concurrency = Number(process.env.LOAD_CONCURRENCY || 8);
if (
  !Number.isInteger(count) ||
  count < 1 ||
  count > 10000 ||
  !Number.isInteger(concurrency) ||
  concurrency < 1 ||
  concurrency > 100
)
  throw new Error('Choose 1–10000 requests and 1–100 workers.');
const timings = [];
let index = 0,
  failed = 0;
await Promise.all(
  Array.from({ length: concurrency }, async () => {
    while (index++ < count) {
      const start = performance.now();
      try {
        const response = await fetch(`${origin}/api/v1/events?limit=12`, {
          signal: AbortSignal.timeout(10000),
        });
        const body = await response.json();
        if (!response.ok || !Array.isArray(body.data)) failed++;
      } catch {
        failed++;
      }
      timings.push(performance.now() - start);
    }
  }),
);
timings.sort((a, b) => a - b);
const percentile = (p) =>
  Math.round(timings[Math.min(timings.length - 1, Math.ceil(timings.length * p) - 1)]);
console.log(
  JSON.stringify(
    {
      requests: timings.length,
      concurrency,
      failed,
      p50Ms: percentile(0.5),
      p95Ms: percentile(0.95),
      p99Ms: percentile(0.99),
    },
    null,
    2,
  ),
);
if (failed || percentile(0.95) > Number(process.env.LOAD_P95_BUDGET_MS || 1500))
  process.exitCode = 1;
