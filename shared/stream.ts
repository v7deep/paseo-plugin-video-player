import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import { MAX_KEYS } from "./blocks.ts";

// A pull protocol lets the client stop prefetching when its buffer is full.
const token = z.string().uuid();
export const openStream = defineRpc({
  name: "media.open",
  input: z.object({
    workspaceId: z.string().min(1),
    path: z.string().min(1),
    nativeMp3: z.boolean().optional(),
    at: z.number().finite().nonnegative(),
  }),
  output: z.object({
    token,
    duration: z.number().positive(),
    mime: z.string(),
    reusable: z.boolean(),
    at: z.number().nonnegative(),
  }),
});

export const openDownload = defineRpc({
  name: "media.download",
  input: z.object({
    workspaceId: z.string().min(1),
    path: z.string().min(1),
    known: z.array(z.uint32()).max(MAX_KEYS),
  }),
  output: z.object({ token, size: z.number().int().nonnegative() }),
});

export const readStream = defineRpc({
  name: "media.read",
  input: z.object({ token, retryOriginal: z.boolean().optional() }),
  output: z.instanceof(Uint8Array), // Empty means end of stream.
});

export const closeStream = defineRpc({
  name: "media.close",
  input: z.object({ token }),
  output: z.boolean(),
});

// Keep preroll DTS positive even for B-frames and AAC priming. MSE undoes this.
export const TIME_BIAS = 1;
export const SESSION_TIMEOUT_MS = 90_000;
