const corsHeaders = {
  "content-type": "application/json",
};

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: corsHeaders,
    });
  }

  const publisherSecret = Deno.env.get("PUBLISHER_SECRET");
  const suppliedSecret = request.headers.get("x-publisher-token");
  if (!publisherSecret || suppliedSecret !== publisherSecret) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: corsHeaders,
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: "Publisher not configured" }), {
      status: 500,
      headers: corsHeaders,
    });
  }

  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/publish_scheduled_articles`, {
    method: "POST",
    headers: {
      apikey: serviceRoleKey,
      authorization: `Bearer ${serviceRoleKey}`,
      "content-type": "application/json",
    },
    body: "{}",
  });

  const payload = await response.text();
  if (!response.ok) {
    return new Response(JSON.stringify({ error: "Publishing RPC failed", detail: payload }), {
      status: 502,
      headers: corsHeaders,
    });
  }

  let result: unknown;
  try {
    result = JSON.parse(payload);
  } catch {
    result = payload;
  }

  return new Response(JSON.stringify({ success: true, result }), {
    status: 200,
    headers: corsHeaders,
  });
});
declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};
