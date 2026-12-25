const fs = require("fs");
const path = require("path");

const base = process.env.ARCHIVE_URL || "https://anatomist-virtualphotography.netlify.app";
const password = process.env.ARCHIVE_PASSWORD;
const source = process.env.STEAM_SCREENSHOTS;

if (!password) throw new Error("ARCHIVE_PASSWORD is required");
if (!source) throw new Error("STEAM_SCREENSHOTS is required");

function slug(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function formatDate(raw) {
  const [year, month, day] = [raw.slice(0, 4), raw.slice(4, 6), raw.slice(6, 8)];
  return new Date(`${year}-${month}-${day}T12:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    timeZone: "UTC"
  });
}

async function login() {
  const response = await fetch(`${base}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password })
  });
  if (!response.ok) throw new Error(`Login failed: ${response.status}`);
  const setCookie = response.headers.get("set-cookie");
  if (!setCookie) throw new Error("Login did not return an auth cookie");
  return setCookie.split(";")[0];
}

async function request(url, options) {
  const response = await fetch(url, options);
  const text = await response.text();
  if (!response.ok) throw new Error(`${response.status} ${url}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

async function main() {
  const cookie = await login();
  const files = fs.readdirSync(source)
    .filter(name => /^\d{8}/.test(name) && /\.(jpg|jpeg|png|webp)$/i.test(name))
    .map(name => path.join(source, name));

  const groups = new Map();
  for (const file of files) {
    const date = path.basename(file).slice(0, 8);
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date).push(file);
  }

  for (const [date, group] of [...groups.entries()].sort()) {
    const title = `Steam Archive — ${formatDate(date)}`;
    const id = slug(title);
    console.log(`Project ${date}: ${group.length} screenshots`);

    await request(`${base}/api/projects`, {
      method: "PUT",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ id, title, date: formatDate(date), category: "Game Photography", description: "", story: "", cover: "", photos: [] })
    });

    const cover = new FormData();
    cover.append("projectId", id);
    cover.append("cover", new Blob([fs.readFileSync(group[0])]), path.basename(group[0]));
    await request(`${base}/api/upload-cover`, { method: "POST", headers: { cookie }, body: cover });

    for (let index = 0; index < group.length; index += 3) {
      const batch = group.slice(index, index + 3);
      const photos = new FormData();
      photos.append("projectId", id);
      for (const file of batch) {
        photos.append("photos", new Blob([fs.readFileSync(file)]), path.basename(file));
      }
      await request(`${base}/api/upload`, { method: "POST", headers: { cookie }, body: photos });
      console.log(`  uploaded ${Math.min(index + 3, group.length)}/${group.length}`);
    }
  }

  console.log("Bulk Steam import complete");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
