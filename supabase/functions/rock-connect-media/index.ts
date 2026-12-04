import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const types: Record<string, [string, string]> = {
  "image/jpeg": ["image", "jpg"], "image/png": ["image", "png"],
  "image/webp": ["image", "webp"], "image/gif": ["image", "gif"],
  "video/mp4": ["video", "mp4"], "video/webm": ["video", "webm"],
  "video/quicktime": ["video", "mov"], "audio/webm": ["audio", "webm"],
  "audio/mp4": ["audio", "m4a"], "audio/ogg": ["audio", "ogg"],
};
const maxSize = 25 * 1024 * 1024;

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers });
  if (request.method !== "POST") return json({ error: "POST required" }, 405);
  try {
    const authorization = request.headers.get("Authorization") || "";
    if (!authorization.startsWith("Bearer ")) return json({ error: "Sign in required" }, 401);
    const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    });
    const { data: auth, error: authError } = await client.auth.getUser(authorization.slice(7));
    if (authError || !auth.user) return json({ error: "Sign in required" }, 401);

    const key = Deno.env.get("CONNECT_DBBYTE_KEY");
    const bucket = Deno.env.get("CONNECT_DBBYTE_BUCKET") || "";
    const configured = !!key && /^[a-z0-9-]{3,63}$/.test(bucket);
    const endpoint = "https://api.dbbyte.com/storage/" + bucket;
    const dbHeaders = { Authorization: "Bearer " + key };
    if (request.headers.get("content-type")?.startsWith("application/json")) {
      const { message_id: id } = await request.json();
      if (typeof id !== "string" || !uuid.test(id)) return json({ error: "Invalid message" }, 400);
      const { data: message, error } = await client.from("rock_connect_messages")
        .select("media_path,room_id").eq("id", id).maybeSingle();
      const path = message?.media_path || "";
      if (error || !message || !path.startsWith("dbbyte:connect-" + message.room_id + "-") || !/^[0-9a-f-]{36}\.[a-z0-9]{2,4}$/i.test(path.slice(("dbbyte:connect-" + message.room_id + "-").length))) {
        return json({ error: "Attachment unavailable" }, 404);
      }
      if (!configured) return json({ error: "Attachment storage unavailable" }, 503);
      const response = await fetch(endpoint + "/sign/" + encodeURIComponent(path.slice(7)), {
        method: "POST", redirect: "error",
        headers: { ...dbHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ expiresIn: 600 }),
      });
      if (!response.ok) return json({ error: "Attachment unavailable" }, 502);
      const { url } = await response.json();
      const signed = new URL(url);
      const providerLink = (signed.origin === "https://api.dbbyte.com" && signed.pathname.startsWith("/signed/")) ||
        (signed.origin === "https://dbbyte.com" && signed.pathname.startsWith("/api/v1/"));
      if (!providerLink || signed.username || signed.password) {
        return json({ error: "Attachment unavailable" }, 502);
      }
      return json({ signedUrl: url });
    }

    if (!configured || Deno.env.get("CONNECT_DBBYTE_UPLOADS") !== "on") return json({ disabled: true });
    if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) {
      return json({ error: "Attachment form required" }, 400);
    }
    if (Number(request.headers.get("content-length")) > maxSize + 65536) {
      return json({ error: "Attachment exceeds 25 MB" }, 413);
    }
    const form = await request.formData();
    const file = form.get("file");
    const room = String(form.get("room_id") || "");
    const reply = String(form.get("reply_to") || "");
    const body = String(form.get("body") || "");
    if (!uuid.test(room) || (reply && !uuid.test(reply)) || !(file instanceof File)) {
      return json({ error: "Invalid attachment request" }, 400);
    }
    const mime = file.type.split(";")[0];
    if (!Object.hasOwn(types, mime) || !file.size || file.size > maxSize) {
      return json({ error: "Unsupported attachment or file exceeds 25 MB" }, 400);
    }
    const membership = await client.rpc("rock_connect_is_member", { p_room: room });
    if (membership.error || membership.data !== true) return json({ error: "Room access required" }, 403);
    if (reply) {
      const target = await client.from("rock_connect_messages").select("id")
        .eq("id", reply).eq("room_id", room).maybeSingle();
      if (target.error || !target.data) return json({ error: "Reply message unavailable" }, 400);
    }

    const [mediaType, extension] = types[mime];
    const filename = "connect-" + room + "-" + crypto.randomUUID() + "." + extension;
    const upload = new FormData();
    upload.set("file", new Blob([file], { type: mime }), filename);
    const response = await fetch(endpoint + "/upload", {
      method: "POST", headers: dbHeaders, body: upload, redirect: "error",
    });
    if (!response.ok) return json({ error: "Attachment upload failed" }, 502);
    const uploaded = await response.json();
    if (uploaded.success !== true || uploaded.name !== filename) {
      return json({ error: "Attachment upload could not be verified" }, 502);
    }

    const { error } = await client.from("rock_connect_messages").insert({
      room_id: room, sender_id: auth.user.id, body,
      media_path: "dbbyte:" + filename, media_type: mediaType, reply_to: reply || null,
    });
    if (error) {
      await fetch(endpoint + "/delete/" + encodeURIComponent(filename), {
        method: "DELETE", headers: dbHeaders, redirect: "error",
      }).catch(() => {});
      return json({ error: "Message could not be saved" }, 409);
    }
    return json({ sent: true });
  } catch {
    return json({ error: "Attachment service unavailable" }, 502);
  }
});
