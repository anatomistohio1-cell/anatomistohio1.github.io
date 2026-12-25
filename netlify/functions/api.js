const crypto = require("crypto");
const Busboy = require("busboy");
const sharp = require("sharp");

const archivePath = "data/archive.json";

function json(statusCode, body, headers = {}) {
  return { statusCode, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) };
}

function githubHeaders(token) {
  return { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
}

async function githubFile(pathName) {
  const token = process.env.GITHUB_TOKEN;
  if (!token || !process.env.GITHUB_OWNER || !process.env.GITHUB_REPO) return null;
  const branch = process.env.GITHUB_BRANCH || "main";
  const response = await fetch(`https://api.github.com/repos/${process.env.GITHUB_OWNER}/${process.env.GITHUB_REPO}/contents/${pathName}?ref=${encodeURIComponent(branch)}`, { headers: githubHeaders(token) });
  if (!response.ok) return null;
  return response.json();
}

async function readArchive() {
  const file = await githubFile(archivePath);
  if (file?.content) return JSON.parse(Buffer.from(file.content.replace(/\n/g, ""), "base64").toString("utf8"));
  return require("../../data/archive.json");
}

async function writeGithubFile(pathName, content, message) {
  const token = process.env.GITHUB_TOKEN;
  if (!token || !process.env.GITHUB_OWNER || !process.env.GITHUB_REPO) throw new Error("GitHub storage is not configured");
  const branch = process.env.GITHUB_BRANCH || "main";
  const api = `https://api.github.com/repos/${process.env.GITHUB_OWNER}/${process.env.GITHUB_REPO}/contents/${pathName}`;
  let sha;
  const current = await fetch(`${api}?ref=${encodeURIComponent(branch)}&t=${Date.now()}`, { headers: githubHeaders(token) });
  if (current.ok) sha = (await current.json()).sha;
  const body = { message, content: Buffer.isBuffer(content) ? content.toString("base64") : Buffer.from(content).toString("base64"), branch };
  if (sha) body.sha = sha;
  const response = await fetch(api, { method: "PUT", headers: { ...githubHeaders(token), "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`GitHub write failed: ${response.status}`);
}

function sign(value) {
  return crypto.createHmac("sha256", process.env.SESSION_SECRET || "netlify-development-secret").update(value).digest("base64url");
}

function isAdmin(event) {
  const cookie = (event.headers.cookie || event.headers.Cookie || "").split(";").map(v => v.trim()).find(v => v.startsWith("archive_admin="));
  if (!cookie) return false;
  const value = cookie.slice("archive_admin=".length);
  const [role, signature] = value.split(".");
  return role === "owner" && signature === sign(role);
}

function route(event) {
  const path = event.path || "";
  const marker = path.lastIndexOf("/api/");
  if (marker >= 0) return path.slice(marker + 5);
  const functionMarker = "/.netlify/functions/api";
  if (path.startsWith(functionMarker)) return path.slice(functionMarker.length).replace(/^\/+/, "");
  return path.split("/").slice(-1)[0];
}

function requestBody(event) {
  if (!event.body) return "";
  return Buffer.from(event.body, event.isBase64Encoded ? "base64" : "utf8").toString("utf8");
}

function parseMultipart(event) {
  return new Promise((resolve, reject) => {
    const fields = {};
    const files = [];
    const busboy = Busboy({ headers: { "content-type": event.headers["content-type"] || event.headers["Content-Type"] } });
    busboy.on("field", (name, value) => { fields[name] = value; });
    busboy.on("file", (name, stream, info) => {
      const chunks = [];
      stream.on("data", chunk => chunks.push(chunk));
      stream.on("end", () => files.push({ field: name, filename: info.filename, contentType: info.mimeType, buffer: Buffer.concat(chunks) }));
    });
    busboy.on("finish", () => resolve({ fields, files }));
    busboy.on("error", reject);
    busboy.end(Buffer.from(event.body || "", event.isBase64Encoded ? "base64" : "utf8"));
  });
}

function safeId(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

exports.handler = async event => {
  const method = (event.httpMethod || "GET").toUpperCase();
  const name = route(event).replace(/^\//, "");

  if (name === "session" && method === "GET") return json(200, { admin: isAdmin(event) });
  if (name === "login" && method === "POST") {
    const password = process.env.ADMIN_PASSWORD;
    let body;
    try { body = JSON.parse(requestBody(event) || "{}"); } catch { return json(400, { error: "Invalid JSON" }); }
    if (!password || body.password !== password) return json(401, { error: "Incorrect password" });
    return json(200, { ok: true }, { "set-cookie": `archive_admin=owner.${sign("owner")}; HttpOnly; Path=/; SameSite=Lax; Secure; Max-Age=${60 * 60 * 8}` });
  }
  if (name === "logout" && method === "POST") return json(200, { ok: true }, { "set-cookie": "archive_admin=; HttpOnly; Path=/; SameSite=Lax; Secure; Max-Age=0" });

  if (name === "archive" && method === "GET") {
    try { return json(200, await readArchive()); } catch (error) { return json(500, { error: error.message }); }
  }

  if (!isAdmin(event)) return json(401, { error: "Unauthorized" });

  if (name === "projects" && method === "PUT") {
    let incoming;
    try { incoming = JSON.parse(requestBody(event) || "{}"); } catch { return json(400, { error: "Invalid JSON" }); }
    if (!incoming.title) return json(400, { error: "Title is required" });
    const archive = await readArchive();
    const id = incoming.id || safeId(incoming.title);
    const project = { id, title: incoming.title, date: incoming.date || "", category: incoming.category || "", description: incoming.description || "", story: incoming.story || "", cover: incoming.cover || "", photos: incoming.photos || [] };
    const index = archive.projects.findIndex(p => p.id === id);
    if (index >= 0) archive.projects[index] = project;
    else archive.projects.push(project);
    try { await writeGithubFile(archivePath, JSON.stringify(archive, null, 2), `Update project ${project.title}`); } catch (error) { return json(503, { error: error.message }); }
    return json(200, project);
  }

  const projectMatch = name.match(/^projects\/([^/]+)$/);
  if (projectMatch && method === "DELETE") {
    const archive = await readArchive();
    const project = archive.projects.find(p => p.id === decodeURIComponent(projectMatch[1]));
    if (!project) return json(404, { error: "Project not found" });
    archive.projects = archive.projects.filter(p => p.id !== project.id);
    try { await writeGithubFile(archivePath, JSON.stringify(archive, null, 2), `Delete project ${project.title}`); } catch (error) { return json(503, { error: error.message }); }
    return json(200, { ok: true });
  }

  const photoMatch = name.match(/^projects\/([^/]+)\/photos\/([^/]+)$/);
  if (photoMatch && method === "DELETE") {
    const archive = await readArchive();
    const project = archive.projects.find(p => p.id === decodeURIComponent(photoMatch[1]));
    if (!project) return json(404, { error: "Project not found" });
    const photoId = decodeURIComponent(photoMatch[2]);
    if (!(project.photos || []).some(p => p.id === photoId)) return json(404, { error: "Photograph not found" });
    project.photos = (project.photos || []).filter(p => p.id !== photoId);
    try { await writeGithubFile(archivePath, JSON.stringify(archive, null, 2), `Delete photograph ${photoId}`); } catch (error) { return json(503, { error: error.message }); }
    return json(200, { ok: true, photoId });
  }

  if (name === "upload-cover" && method === "POST") {
    try {
      const { fields, files } = await parseMultipart(event);
      const cover = files.find(file => file.field === "cover");
      const projectId = safeId(fields.projectId);
      if (!cover) return json(400, { error: "No cover image supplied" });
      const archive = await readArchive();
      const project = archive.projects.find(p => p.id === projectId);
      if (!project) return json(404, { error: "Project not found" });
      const ext = (cover.filename.match(/\.[a-z0-9]+$/i)?.[0] || ".jpg").toLowerCase();
      const filename = `${projectId}-cover${ext}`;
      const optimized = await sharp(cover.buffer).rotate().resize({ width: 2400, withoutEnlargement: true }).jpeg({ quality: 86 }).toBuffer();
      await writeGithubFile(`optimized/${filename}`, optimized, `Upload cover ${project.title}`);
      project.cover = `/optimized/${filename}`;
      await writeGithubFile(archivePath, JSON.stringify(archive, null, 2), `Update cover ${project.title}`);
      return json(200, { cover: project.cover });
    } catch (error) { return json(400, { error: error.message }); }
  }

  if (name === "upload" && method === "POST") {
    try {
      const { fields, files } = await parseMultipart(event);
      const projectId = safeId(fields.projectId);
      const archive = await readArchive();
      const project = archive.projects.find(p => p.id === projectId);
      if (!project) return json(404, { error: "Project not found" });
      const photos = files.filter(file => file.field === "photos");
      if (!photos.length) return json(400, { error: "No photographs supplied" });
      const saved = [];
      for (const file of photos) {
        const id = `${projectId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const ext = (file.filename.match(/\.[a-z0-9]+$/i)?.[0] || ".jpg").toLowerCase();
        const base = id;
        const optimized = await sharp(file.buffer).rotate().resize({ width: 2400, withoutEnlargement: true }).jpeg({ quality: 86 }).toBuffer();
        await writeGithubFile(`originals/${base}${ext}`, file.buffer, `Upload original ${file.filename}`);
        await writeGithubFile(`optimized/${base}.jpg`, optimized, `Upload optimized ${file.filename}`);
        saved.push({ id: base, title: "", description: "", location: "", notes: "", display: `/optimized/${base}.jpg`, original: `/originals/${base}${ext}` });
      }
      project.photos.push(...saved);
      await writeGithubFile(archivePath, JSON.stringify(archive, null, 2), `Update photographs ${project.title}`);
      return json(201, saved);
    } catch (error) { return json(400, { error: error.message }); }
  }

  return json(404, { error: "Not found" });
};
