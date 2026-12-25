require("dotenv").config();
const express = require("express");
const session = require("express-session");
const multer = require("multer");
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 30 * 1024 * 1024 } });
const root = __dirname;
const dataPath = path.join(root, "data", "archive.json");

app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));
app.use(session({
  secret: process.env.SESSION_SECRET || "development-only-change-me",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" }
}));

function readArchive() {
  return JSON.parse(fs.readFileSync(dataPath, "utf8"));
}

function writeArchive(data) {
  fs.writeFileSync(dataPath, JSON.stringify(data, null, 2));
}

function requireAdmin(req, res, next) {
  if (req.session.admin) return next();
  res.status(401).json({ error: "Unauthorized" });
}

async function githubRequest(url, options = {}) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("GitHub is not configured");
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(options.headers || {}) }
  });
  if (!response.ok) throw new Error(`GitHub API ${response.status}: ${await response.text()}`);
  return response;
}

async function commitGitHubFile(repoPath, content, message) {
  if (!process.env.GITHUB_TOKEN) return;
  const owner = process.env.GITHUB_OWNER;
  const repo = process.env.GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || "main";
  const api = `https://api.github.com/repos/${owner}/${repo}/contents/${repoPath}`;
  let sha;
  try {
    const current = await githubRequest(`${api}?ref=${encodeURIComponent(branch)}`).then(r => r.json());
    sha = current.sha;
  } catch {}
  await githubRequest(api, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, content: Buffer.isBuffer(content) ? content.toString("base64") : Buffer.from(content).toString("base64"), branch, ...(sha ? { sha } : {}) })
  });
}

async function deleteGitHubFile(repoPath, message) {
  if (!process.env.GITHUB_TOKEN) return;
  const owner = process.env.GITHUB_OWNER;
  const repo = process.env.GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || "main";
  const api = `https://api.github.com/repos/${owner}/${repo}/contents/${repoPath}`;
  let current;
  try {
    current = await githubRequest(`${api}?ref=${encodeURIComponent(branch)}&t=${Date.now()}`).then(r => r.json());
  } catch {
    return;
  }
  if (!current.sha) return;
  await githubRequest(api, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, sha: current.sha, branch })
  });
}

app.post("/api/login", (req, res) => {
  if (!process.env.ADMIN_PASSWORD) return res.status(503).json({ error: "Admin password is not configured" });
  if (req.body.password !== process.env.ADMIN_PASSWORD) return res.status(401).json({ error: "Incorrect password" });
  req.session.admin = true;
  res.json({ ok: true });
});

app.post("/api/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get("/api/session", (req, res) => res.json({ admin: Boolean(req.session.admin) }));
app.get("/api/archive", (req, res) => res.json(readArchive()));

app.put("/api/projects", requireAdmin, (req, res) => {
  const archive = readArchive();
  const incoming = req.body;
  if (!incoming.title) return res.status(400).json({ error: "Title is required" });
  const id = incoming.id || incoming.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const existing = archive.projects.findIndex(p => p.id === id);
  const project = { id, title: incoming.title, date: incoming.date || "", category: incoming.category || "", description: incoming.description || "", story: incoming.story || "", cover: incoming.cover || "", photos: incoming.photos || [] };
  if (existing >= 0) archive.projects[existing] = project;
  else archive.projects.push(project);
  writeArchive(archive);
  commitGitHubFile("data/archive.json", JSON.stringify(archive, null, 2), `Update archive project ${project.title}`).catch(console.error);
  res.json(project);
});

app.delete("/api/projects/:id", requireAdmin, (req, res) => {
  const archive = readArchive();
  const project = archive.projects.find(p => p.id === req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const removePublicUrl = url => {
    if (!url || !url.startsWith("/")) return;
    const relative = url.replace(/^\/+/, "");
    const file = path.join(root, "public", relative);
    if (file.startsWith(path.join(root, "public")) && fs.existsSync(file)) fs.unlinkSync(file);
  };
  const removeOriginalUrl = url => {
    if (!url || !url.startsWith("/originals/")) return;
    const file = path.join(root, "storage", "originals", path.basename(url));
    if (fs.existsSync(file)) fs.unlinkSync(file);
  };
  removePublicUrl(project.cover);
  for (const photo of project.photos || []) {
    removePublicUrl(photo.display);
    removeOriginalUrl(photo.original);
  }
  archive.projects = archive.projects.filter(p => p.id !== req.params.id);
  writeArchive(archive);
  if (project.cover) deleteGitHubFile(project.cover.replace(/^\/optimized\//, "optimized/"), `Delete cover for ${project.title}`).catch(console.error);
  for (const photo of project.photos || []) {
    if (photo.display) deleteGitHubFile(photo.display.replace(/^\/optimized\//, "optimized/"), `Delete photograph ${photo.title}`).catch(console.error);
    if (photo.original) deleteGitHubFile(photo.original.replace(/^\/originals\//, "originals/"), `Delete original ${photo.title}`).catch(console.error);
  }
  commitGitHubFile("data/archive.json", JSON.stringify(archive, null, 2), "Delete archive project").catch(console.error);
  res.json({ ok: true });
});

app.delete("/api/projects/:projectId/photos/:photoId", requireAdmin, (req, res) => {
  const archive = readArchive();
  const project = archive.projects.find(p => p.id === req.params.projectId);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const photo = (project.photos || []).find(p => p.id === req.params.photoId);
  if (!photo) return res.status(404).json({ error: "Photograph not found" });

  const removePublicUrl = url => {
    if (!url?.startsWith("/")) return;
    const file = path.join(root, "public", url.replace(/^\/+/, ""));
    if (file.startsWith(path.join(root, "public")) && fs.existsSync(file)) fs.unlinkSync(file);
  };
  const removeOriginalUrl = url => {
    if (!url?.startsWith("/originals/")) return;
    const file = path.join(root, "storage", "originals", path.basename(url));
    if (fs.existsSync(file)) fs.unlinkSync(file);
  };
  removePublicUrl(photo.display);
  removeOriginalUrl(photo.original);
  project.photos = (project.photos || []).filter(p => p.id !== req.params.photoId);
  writeArchive(archive);

  if (photo.display) deleteGitHubFile(photo.display.replace(/^\/optimized\//, "optimized/"), `Delete photograph ${photo.title}`).catch(console.error);
  if (photo.original) deleteGitHubFile(photo.original.replace(/^\/originals\//, "originals/"), `Delete original ${photo.title}`).catch(console.error);
  commitGitHubFile("data/archive.json", JSON.stringify(archive, null, 2), `Delete photograph ${photo.title}`).catch(console.error);
  res.json({ ok: true, photoId: photo.id });
});

app.post("/api/upload-cover", requireAdmin, upload.single("cover"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No cover image supplied" });
  const projectId = String(req.body.projectId || "untitled").replace(/[^a-z0-9-_]/g, "");
  const archive = readArchive();
  const project = archive.projects.find(p => p.id === projectId);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const ext = path.extname(req.file.originalname).toLowerCase() || ".jpg";
  const filename = `${projectId}-cover${ext}`;
  const filePath = path.join(root, "public", "optimized", filename);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  await sharp(req.file.buffer).rotate().resize({ width: 2400, withoutEnlargement: true }).jpeg({ quality: 86 }).toFile(filePath);
  project.cover = `/optimized/${filename}`;
  writeArchive(archive);
  await commitGitHubFile(`optimized/${filename}`, fs.readFileSync(filePath), `Upload cover for ${project.title}`).catch(console.error);
  await commitGitHubFile("data/archive.json", JSON.stringify(archive, null, 2), `Update cover for ${project.title}`).catch(console.error);
  res.json({ cover: project.cover });
});

app.post("/api/upload", requireAdmin, upload.array("photos", 20), async (req, res) => {
  if (!req.files?.length) return res.status(400).json({ error: "No photographs supplied" });
  const projectId = String(req.body.projectId || "untitled").replace(/[^a-z0-9-_]/g, "");
  const archive = readArchive();
  const project = archive.projects.find(p => p.id === projectId);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const saved = [];
  for (const file of req.files) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const ext = (path.extname(file.originalname).toLowerCase() || ".jpg");
    const base = `${projectId}-${id}`;
    const originalPath = path.join(root, "storage", "originals", `${base}${ext}`);
    const displayPath = path.join(root, "public", "optimized", `${base}.jpg`);
    fs.mkdirSync(path.dirname(originalPath), { recursive: true });
    fs.mkdirSync(path.dirname(displayPath), { recursive: true });
    fs.writeFileSync(originalPath, file.buffer);
    await sharp(file.buffer).rotate().resize({ width: 2400, withoutEnlargement: true }).jpeg({ quality: 86 }).toFile(displayPath);
    await commitGitHubFile(`originals/${base}${ext}`, file.buffer, `Upload original ${file.originalname}`).catch(console.error);
    await commitGitHubFile(`optimized/${base}.jpg`, fs.readFileSync(displayPath), `Upload optimized ${file.originalname}`).catch(console.error);
    saved.push({ id: base, title: "", description: "", location: "", notes: "", display: `/optimized/${base}.jpg`, original: `/originals/${base}${ext}` });
  }
  project.photos.push(...saved);
  writeArchive(archive);
  await commitGitHubFile("data/archive.json", JSON.stringify(archive, null, 2), `Update photographs for ${project.title}`).catch(console.error);
  res.status(201).json(saved);
});

app.get("/originals/:filename", (req, res, next) => {
  const filename = path.basename(req.params.filename);
  const file = path.join(root, "storage", "originals", filename);
  if (!fs.existsSync(file)) return next();
  res.download(file);
});
app.use(express.static(path.join(root, "public"), { extensions: ["html"] }));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(root, "public", "index.html"));
});
app.use((req, res) => res.status(404).json({ error: "Not found" }));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`THE ARCHIVE listening on http://localhost:${port}`));
