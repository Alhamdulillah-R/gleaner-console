# Gleaner Console

Web console for [Gleaner](https://github.com/Alhamdulillah-R/gleaner), the spot instance
scheduler. It talks to `gleaner brain` only through the HTTP API in
[`api/openapi.yaml`](https://github.com/Alhamdulillah-R/gleaner/blob/main/api/openapi.yaml)
and builds to plain static files.

The console is never on the request data path. If it is down, nothing else is affected.

## Pages

| Page | What it shows |
|---|---|
| Overview | Capacity vs target, instance counts, spend against caps, alerts |
| Gateways | Regional gateways, heartbeat, capacity, workers behind each |
| Instances | Filterable instance table with drain and terminate |
| Workloads | Concurrency, SLA vs measured p95, replicas A and B |
| Placement | Candidates, current plan, what-if preview before saving |
| Events | Reclaim recoveries (per day, time distribution, failed requests) and the timeline |
| Cost | Spend by day, region, instance type or workload, month-end projection |
| Settings | Regions, budget, placement, workloads, images, gateway, history, client tokens |

English by default, Simplified Chinese available. Overview, Events and Cost work on a phone.

## Development

Requires Node.js 22+ and pnpm.

```sh
pnpm install
pnpm dev
```

Open the printed URL, enter the brain address (without `/api/v1`) and the admin token.
The brain must list the console's origin in its CORS config.

### API client

`src/api/schema.ts` is generated from the brain's OpenAPI contract. Regenerate it whenever
the contract changes:

```sh
pnpm gen:api         # from the main branch on GitHub
pnpm gen:api:local   # from ../../go-dev/Gleaner/api/openapi.yaml
```

## Build

```sh
pnpm build
```

`dist/` is a static site with relative asset paths and hash routing, so it can be served
from any directory of any static file server.

## License

Apache-2.0
