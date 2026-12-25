/**
 * Cloudflare Pages Function for /api/* routes.
 * Mirrors netlify/functions/api.js using Web Standard APIs.
 */

const ARCHIVE_PATH = "data/archive.json";

function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function githubHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "the-archive-cloudflare-pages",
  };
}

function uint8ArrayToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUtf8(base64) {
  const clean = base64.replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

async function githubFile(env, pathName) {
  const { GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO, GITHUB_BRANCH } = env;
  if (!GITHUB_TOKEN || !GITHUB_OWNER || !GITHUB_REPO) return null;
  const branch = GITHUB_BRANCH || "main";
  const response = await fetch(
    `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${pathName}?ref=${encodeURIComponent(branch)}`,
    { headers: githubHeaders(GITHUB_TOKEN) }
  );
  if (!response.ok) return null;
  return response.json();
}

async function readArchive(env) {
  const file = await githubFile(env, ARCHIVE_PATH);
  if (file?.content) {
    return JSON.parse(base64ToUtf8(file.content));
  }
  return { projects: [] };
}

async function writeGithubFile(env, pathName, content, message) {
  const { GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO, GITHUB_BRANCH } = env;
  if (!GITHUB_TOKEN || !GITHUB_OWNER || !GITHUB_REPO) {
    throw new Error("GitHub storage is not configured");
  }
  const branch = GITHUB_BRANCH || "main";
  const api = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${pathName}`;
  let sha;
  const current = await fetch(`${api}?ref=${encodeURIComponent(branch)}&t=${Date.now()}`, {
    headers: githubHeaders(GITHUB_TOKEN),
  });
  if (current.ok) sha = (await current.json()).sha;

  const bytes =
    content instanceof Uint8Array
      ? content
      : new TextEncoder().encode(String(content));

  const body = { message, content: uint8ArrayToBase64(bytes), branch };
  if (sha) body.sha = sha;

  const response = await fetch(api, {
    method: "PUT",
    headers: { ...githubHeaders(GITHUB_TOKEN), "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`GitHub write failed: ${response.status}`);
}

async function sign(env, value) {
  const secret = env.SESSION_SECRET || "cloudflare-development-secret";
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function isAdmin(request, env) {
  const cookieHeader = request.headers.get("cookie") || "";
  const cookie = cookieHeader
    .split(";")
    .map(v => v.trim())
    .find(v => v.startsWith("archive_admin="));
  if (!cookie) return false;
  const value = cookie.slice("archive_admin=".length);
  const [role, signature] = value.split(".");
  return role === "owner" && signature === (await sign(env, role));
}

function safeId(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const method = request.method.toUpperCase();
  const pathParam = params.path;
  const name = (Array.isArray(pathParam) ? pathParam.join("/") : String(pathParam || "")).replace(/^\//, "");

  if (name === "session" && method === "GET") {
    return json(200, { admin: await isAdmin(request, env) });
  }

  if (name === "login" && method === "POST") {
    const password = env.ADMIN_PASSWORD;
    let body;
    try {
      body = await request.json();
    } catch {
      return json(400, { error: "Invalid JSON" });
    }
    if (!password || body?.password !== password) {
      return json(401, { error: "Incorrect password" });
    }
    const token = await sign(env, "owner");
    return json(
      200,
      { ok: true },
      {
        "set-cookie": `archive_admin=owner.${token}; HttpOnly; Path=/; SameSite=Lax; Secure; Max-Age=${60 * 60 * 8}`,
      }
    );
  }

  if (name === "logout" && method === "POST") {
    return json(
      200,
      { ok: true },
      {
        "set-cookie": "archive_admin=; HttpOnly; Path=/; SameSite=Lax; Secure; Max-Age=0",
      }
    );
  }

  if (name === "archive" && method === "GET") {
    try {
      return json(200, await readArchive(env));
    } catch (error) {
      return json(500, { error: error.message });
    }
  }

  if (!(await isAdmin(request, env))) {
    return json(401, { error: "Unauthorized" });
  }

  if (name === "projects" && method === "PUT") {
    let incoming;
    try {
      incoming = await request.json();
    } catch {
      return json(400, { error: "Invalid JSON" });
    }
    if (!incoming?.title) return json(400, { error: "Title is required" });
    const archive = await readArchive(env);
    const id = incoming.id || safeId(incoming.title);
    const project = {
      id,
      title: incoming.title,
      date: incoming.date || "",
      category: incoming.category || "",
      description: incoming.description || "",
      story: incoming.story || "",
      cover: incoming.cover || "",
      photos: incoming.photos || [],
    };
    const index = archive.projects.findIndex(p => p.id === id);
    if (index >= 0) archive.projects[index] = project;
    else archive.projects.push(project);
    try {
      await writeGithubFile(env, ARCHIVE_PATH, JSON.stringify(archive, null, 2), `Update project ${project.title}`);
    } catch (error) {
      return json(503, { error: error.message });
    }
    return json(200, project);
  }

  const projectMatch = name.match(/^projects\/([^/]+)$/);
  if (projectMatch && method === "DELETE") {
    const archive = await readArchive(env);
    const project = archive.projects.find(p => p.id === decodeURIComponent(projectMatch[1]));
    if (!project) return json(404, { error: "Project not found" });
    archive.projects = archive.projects.filter(p => p.id !== project.id);
    try {
      await writeGithubFile(env, ARCHIVE_PATH, JSON.stringify(archive, null, 2), `Delete project ${project.title}`);
    } catch (error) {
      return json(503, { error: error.message });
    }
    return json(200, { ok: true });
  }

  const photoMatch = name.match(/^projects\/([^/]+)\/photos\/([^/]+)$/);
  if (photoMatch && method === "DELETE") {
    const archive = await readArchive(env);
    const project = archive.projects.find(p => p.id === decodeURIComponent(photoMatch[1]));
    if (!project) return json(404, { error: "Project not found" });
    const photoId = decodeURIComponent(photoMatch[2]);
    if (!(project.photos || []).some(p => p.id === photoId)) {
      return json(404, { error: "Photograph not found" });
    }
    project.photos = (project.photos || []).filter(p => p.id !== photoId);
    try {
      await writeGithubFile(env, ARCHIVE_PATH, JSON.stringify(archive, null, 2), `Delete photograph ${photoId}`);
    } catch (error) {
      return json(503, { error: error.message });
    }
    return json(200, { ok: true, photoId });
  }

  if (name === "upload-cover" && method === "POST") {
    try {
      const formData = await request.formData();
      const cover = formData.get("cover");
      const projectId = safeId(formData.get("projectId"));
      if (!cover || typeof cover === "string") {
        return json(400, { error: "No cover image supplied" });
      }
      const archive = await readArchive(env);
      const project = archive.projects.find(p => p.id === projectId);
      if (!project) return json(404, { error: "Project not found" });
      const ext = (cover.name.match(/\.[a-z0-9]+$/i)?.[0] || ".jpg").toLowerCase();
      const filename = `${projectId}-cover${ext}`;
      const bytes = new Uint8Array(await cover.arrayBuffer());
      await writeGithubFile(env, `optimized/${filename}`, bytes, `Upload cover ${project.title}`);
      project.cover = `/optimized/${filename}`;
      await writeGithubFile(env, ARCHIVE_PATH, JSON.stringify(archive, null, 2), `Update cover ${project.title}`);
      return json(200, { cover: project.cover });
    } catch (error) {
      return json(400, { error: error.message });
    }
  }

  if (name === "upload" && method === "POST") {
    try {
      const formData = await request.formData();
      const projectId = safeId(formData.get("projectId"));
      const archive = await readArchive(env);
      const project = archive.projects.find(p => p.id === projectId);
      if (!project) return json(404, { error: "Project not found" });
      const photos = formData.getAll("photos").filter(f => f && typeof f !== "string");
      if (!photos.length) return json(400, { error: "No photographs supplied" });
      const saved = [];
      for (const file of photos) {
        const id = `${projectId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const ext = (file.name.match(/\.[a-z0-9]+$/i)?.[0] || ".jpg").toLowerCase();
        const base = id;
        const bytes = new Uint8Array(await file.arrayBuffer());
        await writeGithubFile(env, `originals/${base}${ext}`, bytes, `Upload original ${file.name}`);
        await writeGithubFile(env, `optimized/${base}${ext}`, bytes, `Upload optimized ${file.name}`);
        saved.push({
          id: base,
          title: "",
          description: "",
          location: "",
          notes: "",
          display: `/optimized/${base}${ext}`,
          original: `/originals/${base}${ext}`,
        });
      }
      project.photos.push(...saved);
      await writeGithubFile(env, ARCHIVE_PATH, JSON.stringify(archive, null, 2), `Update photographs ${project.title}`);
      return json(201, saved);
    } catch (error) {
      return json(400, { error: error.message });
    }
  }

  return json(404, { error: "Not found" });
}
