import { start_server } from "./scripts/server.mjs";

const port = Number(process.env.PORT || 5189);
start_server(port);
