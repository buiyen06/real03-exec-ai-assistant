import { run } from "./suite.ts";

await run(process.argv.includes("--live"));
