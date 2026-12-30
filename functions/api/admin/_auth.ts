export interface Env {
  ADMIN_PASSWORD?: string;
  GITHUB_TOKEN?: string;
  GITHUB_REPO?: string; // e.g. "Mk7676R8/htbnote"
  GITHUB_BRANCH?: string; // default "main"
  SUBSCRIBE_WEBHOOK_URL?: string;
}

export function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function verifyAdmin(request: Request, env: Env): boolean {
  const expected = env.ADMIN_PASSWORD;
  if (!expected) return false;
  const provided = request.headers.get('X-Admin-Password') || '';
  if (provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

function githubHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'htbnote-cms',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

export async function ghGetFile(env: Env, filePath: string) {
  const repo = env.GITHUB_REPO || 'Mk7676R8/htbnote';
  const branch = env.GITHUB_BRANCH || 'main';
  const token = env.GITHUB_TOKEN;
  if (!token) throw new Error('Missing GITHUB_TOKEN environment variable on Cloudflare Pages.');

  const url = `https://api.github.com/repos/${repo}/contents/${filePath}?ref=${encodeURIComponent(branch)}`;
  const res = await fetch(url, { headers: githubHeaders(token) });
  if (res.status === 404) return null;
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GitHub GET ${filePath} failed (${res.status}): ${errText}`);
  }
  const data = (await res.json()) as { sha: string; content: string };
  const binary = atob(data.content.replace(/\n/g, ''));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const text = new TextDecoder().decode(bytes);
  return { sha: data.sha, text };
}

export async function ghPutFile(env: Env, filePath: string, content: string, message: string, sha?: string) {
  const repo = env.GITHUB_REPO || 'Mk7676R8/htbnote';
  const branch = env.GITHUB_BRANCH || 'main';
  const token = env.GITHUB_TOKEN;
  if (!token) throw new Error('Missing GITHUB_TOKEN environment variable on Cloudflare Pages.');

  const bytes = new TextEncoder().encode(content);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  const base64 = btoa(binary);

  const url = `https://api.github.com/repos/${repo}/contents/${filePath}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      ...githubHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message,
      content: base64,
      branch,
      ...(sha ? { sha } : {}),
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GitHub PUT ${filePath} failed (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function ghTriggerWorkflow(
  env: Env,
  workflowFile: string,
  inputs: Record<string, string>
) {
  const repo = env.GITHUB_REPO || 'Mk7676R8/htbnote';
  const branch = env.GITHUB_BRANCH || 'main';
  const token = env.GITHUB_TOKEN;
  if (!token) throw new Error('Missing GITHUB_TOKEN environment variable on Cloudflare Pages.');

  const url = `https://api.github.com/repos/${repo}/actions/workflows/${workflowFile}/dispatches`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      ...githubHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ref: branch, inputs }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GitHub workflow dispatch failed (${res.status}): ${errText}`);
  }
}
