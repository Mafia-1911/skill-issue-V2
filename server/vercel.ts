// Entry point for the Vercel Function (bundled by scripts/build-vercel.ts).
// Vercel's Node.js runtime calls a classic (req, res) listener; Hono's Node
// adapter turns that into a fetch Request for the app.
import { getRequestListener } from "@hono/node-server";
import { createApp } from "./app.ts";

export default getRequestListener(createApp().fetch);
